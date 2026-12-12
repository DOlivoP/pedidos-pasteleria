package com.pedidosautomaticos.api.exception;

import com.pedidosautomaticos.api.model.OrderRequest;
import com.pedidosautomaticos.api.service.OrderService;
import com.pedidosautomaticos.api.service.PhotoService;
import java.util.LinkedHashMap;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.TypeMismatchException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.multipart.support.MissingServletRequestPartException;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

/**
 * Convierte las excepciones en respuestas de error, todas con el mismo formato: ProblemDetail
 * (RFC 9457), que ya trae Spring. Por ejemplo:
 *
 * <pre>
 * { "status": 404, "title": "No encontrado", "detail": "No encontramos ese pedido.", "instance": "/api/orders/..." }
 * </pre>
 *
 * "detail" siempre está en español y listo para mostrarse en la app.
 *
 * @RestControllerAdvice: Spring llama a estos métodos cuando un controlador lanza una
 * excepción, así ningún controlador necesita try/catch. Hereda de
 * ResponseEntityExceptionHandler, que ya resuelve los errores comunes de Spring MVC (ruta que
 * no existe, método no permitido...); aquí se cambian algunos mensajes al español.
 */
@RestControllerAdvice
public class GlobalExceptionHandler extends ResponseEntityExceptionHandler {

    public static final String FORBIDDEN_MESSAGE = "Solo un admin de la pastelería puede hacer esto.";

    private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);

    @ExceptionHandler(NotFoundException.class)
    ProblemDetail notFound(NotFoundException e) {
        return problem(HttpStatus.NOT_FOUND, "No encontrado", e.getMessage());
    }

    @ExceptionHandler(InvalidRequestException.class)
    ProblemDetail invalid(InvalidRequestException e) {
        return problem(HttpStatus.BAD_REQUEST, "Datos no válidos", e.getMessage());
    }

    @ExceptionHandler(PayloadTooLargeException.class)
    ProblemDetail tooLarge(PayloadTooLargeException e) {
        return problem(HttpStatus.CONTENT_TOO_LARGE, "Archivo muy grande", e.getMessage());
    }

    @ExceptionHandler(ConflictException.class)
    ProblemDetail conflict(ConflictException e) {
        return problem(HttpStatus.CONFLICT, "Conflicto", e.getMessage());
    }

    /**
     * Dos personas guardaron lo mismo casi al mismo tiempo, y Hibernate lo detectó con @Version.
     * La excepción dice qué entidad chocó: un pedido o una solicitud.
     */
    @ExceptionHandler(ObjectOptimisticLockingFailureException.class)
    ProblemDetail staleData(ObjectOptimisticLockingFailureException e) {
        boolean request = OrderRequest.class.getName().equals(e.getPersistentClassName());
        return problem(HttpStatus.CONFLICT, "Conflicto", request ? "Esta solicitud ya se revisó." : OrderService.STALE_MESSAGE);
    }

    /**
     * @PreAuthorize negó el permiso: la persona tiene sesión, pero no el rol. 403 y no 401, porque
     * volver a entrar no lo arregla.
     */
    @ExceptionHandler(AccessDeniedException.class)
    ProblemDetail forbidden(AccessDeniedException e) {
        return problem(HttpStatus.FORBIDDEN, "Sin permiso", FORBIDDEN_MESSAGE);
    }

    @ExceptionHandler(UnauthorizedException.class)
    ProblemDetail unauthorized(UnauthorizedException e) {
        return problem(HttpStatus.UNAUTHORIZED, "Sin sesión", e.getMessage());
    }

    @ExceptionHandler(TooManyRequestsException.class)
    ProblemDetail tooManyRequests(TooManyRequestsException e) {
        return problem(HttpStatus.TOO_MANY_REQUESTS, "Demasiadas peticiones", e.getMessage());
    }

    /** El correo no salió. 503: el problema es del servidor de correo y se puede intentar otra vez. */
    @ExceptionHandler(EmailNotSentException.class)
    ProblemDetail emailNotSent(EmailNotSentException e) {
        return problem(HttpStatus.SERVICE_UNAVAILABLE, "Correo no enviado", e.getMessage());
    }

    /**
     * Cualquier otro error es un error del servidor. Se guarda completo en el log para
     * investigarlo, pero a la app solo le llega un mensaje general: los detalles internos
     * (consultas, nombres de clases) no deben salir de la API.
     */
    @ExceptionHandler(Exception.class)
    ProblemDetail unexpected(Exception e) {
        log.error("Error no esperado", e);
        return problem(HttpStatus.INTERNAL_SERVER_ERROR, "Error del servidor", "Algo salió mal. Vuelve a intentarlo.");
    }

    /** Falló una regla de Bean Validation (@NotBlank, @Positive...) del cuerpo de la petición. */
    @Override
    protected ResponseEntity<Object> handleMethodArgumentNotValid(
            MethodArgumentNotValidException ex, HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        // Un mensaje por campo, por si la app quiere marcar cada uno. "detail" lleva el primero.
        Map<String, String> errors = new LinkedHashMap<>();
        for (FieldError error : ex.getBindingResult().getFieldErrors()) {
            errors.putIfAbsent(error.getField(), error.getDefaultMessage());
        }
        String detail = errors.isEmpty() ? "Revisa los datos." : errors.values().iterator().next();
        ProblemDetail body = problem(HttpStatus.BAD_REQUEST, "Datos no válidos", detail);
        body.setProperty("errors", errors);
        return handleExceptionInternal(ex, body, headers, status, request);
    }

    /** El JSON está mal escrito, trae un "kind" que no existe o un valor del tipo equivocado. */
    @Override
    protected ResponseEntity<Object> handleHttpMessageNotReadable(
            HttpMessageNotReadableException ex, HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        ProblemDetail body = problem(HttpStatus.BAD_REQUEST, "Datos no válidos", "La petición trae datos con un formato que no se entiende.");
        return handleExceptionInternal(ex, body, headers, status, request);
    }

    /** Un parámetro de la ruta o de la URL no se pudo convertir, como un id que no es UUID. */
    @Override
    protected ResponseEntity<Object> handleTypeMismatch(
            TypeMismatchException ex, HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        ProblemDetail body = problem(HttpStatus.BAD_REQUEST, "Datos no válidos", "Revisa el valor de " + ex.getPropertyName() + ".");
        return handleExceptionInternal(ex, body, headers, status, request);
    }

    @Override
    protected ResponseEntity<Object> handleMissingServletRequestParameter(
            MissingServletRequestParameterException ex, HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        ProblemDetail body = problem(HttpStatus.BAD_REQUEST, "Datos no válidos", "Falta el parámetro " + ex.getParameterName() + ".");
        return handleExceptionInternal(ex, body, headers, status, request);
    }

    /** La foto pasa de spring.servlet.multipart.max-file-size. 413 es "el contenido es demasiado grande". */
    @Override
    protected ResponseEntity<Object> handleMaxUploadSizeExceededException(
            MaxUploadSizeExceededException ex, HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        ProblemDetail body = problem(HttpStatus.CONTENT_TOO_LARGE, "Archivo muy grande", PhotoService.TOO_LARGE);
        return handleExceptionInternal(ex, body, headers, status, request);
    }

    @Override
    protected ResponseEntity<Object> handleMissingServletRequestPart(
            MissingServletRequestPartException ex, HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        ProblemDetail body = problem(HttpStatus.BAD_REQUEST, "Datos no válidos", "Falta la foto.");
        return handleExceptionInternal(ex, body, headers, status, request);
    }

    private static ProblemDetail problem(HttpStatus status, String title, String detail) {
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(status, detail);
        problem.setTitle(title);
        return problem;
    }
}
