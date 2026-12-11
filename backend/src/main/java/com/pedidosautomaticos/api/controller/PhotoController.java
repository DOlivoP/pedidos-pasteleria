package com.pedidosautomaticos.api.controller;

import com.pedidosautomaticos.api.dto.photo.PhotoIdResponse;
import com.pedidosautomaticos.api.service.PhotoService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.io.IOException;
import java.time.Duration;
import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

/**
 * Las fotos. Subir, copiar y borrar piden sesión. Ver una foto está abierto en SecurityConfig,
 * porque las del catálogo visible las ve el cliente; PhotoService decide quién ve cada una.
 */
@RestController
@RequestMapping("/api/photos")
@Tag(name = "Fotos")
public class PhotoController {

    private final PhotoService photos;

    public PhotoController(PhotoService photos) {
        this.photos = photos;
    }

    /**
     * La foto llega como multipart/form-data, el formato con el que los navegadores mandan
     * archivos, en un campo llamado "file". @RequestPart lo saca de la petición.
     */
    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    @SecurityRequirement(name = "bearer")
    @Operation(summary = "Sube una foto sin usar", description = "JPEG, PNG o WebP de hasta 2 MB. Se borra sola si en un día nadie la usa.")
    public PhotoIdResponse upload(@RequestPart("file") MultipartFile file) throws IOException {
        return photos.upload(file.getBytes());
    }

    /**
     * Las fotos nunca cambian: una foto nueva siempre tiene otro id. Por eso el navegador puede
     * guardarla en su caché un día entero. "private" evita que la guarde un proxy compartido.
     */
    @GetMapping("/{id}")
    @Operation(summary = "La imagen", description = "Las de modelos visibles son públicas; las demás piden la sesión de su pastelería.")
    public ResponseEntity<byte[]> get(@PathVariable UUID id) {
        PhotoService.PhotoFile file = photos.read(id);
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(file.contentType()))
                .cacheControl(CacheControl.maxAge(Duration.ofDays(1)).cachePrivate())
                .body(file.content());
    }

    @PostMapping("/{id}/copy")
    @ResponseStatus(HttpStatus.CREATED)
    @SecurityRequirement(name = "bearer")
    @Operation(summary = "Copia una foto de la pastelería", description = "Por ejemplo, para usar la foto de un pedido en un modelo del catálogo.")
    public PhotoIdResponse copy(@PathVariable UUID id) {
        return photos.copy(id);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @SecurityRequirement(name = "bearer")
    @Operation(summary = "Borra una foto sin usar", description = "Responde 409 si un modelo, pedido o solicitud la está usando.")
    public void delete(@PathVariable UUID id) {
        photos.deleteUnattached(id);
    }
}
