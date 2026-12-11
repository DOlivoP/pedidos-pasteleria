# Imagen de la API para el hosting. Se construye en dos etapas: la primera compila con Maven y
# el JDK completo; la segunda solo lleva el JRE y el jar, así la imagen final pesa menos.

# Etapa 1: compilar.
FROM eclipse-temurin:21-jdk AS build
WORKDIR /app
# Primero solo lo que define las dependencias. Docker guarda cada paso en caché: mientras el
# pom.xml no cambie, no vuelve a descargar las dependencias aunque cambie el código.
COPY mvnw pom.xml ./
COPY .mvn .mvn
RUN ./mvnw -B -q dependency:go-offline
COPY src src
# Las pruebas ya corrieron en el CI; aquí solo se arma el jar.
RUN ./mvnw -B -q package -DskipTests

# Etapa 2: correr.
FROM eclipse-temurin:21-jre
WORKDIR /app
# Un usuario sin permisos de administrador: si alguien tomara control del proceso, no podría
# tocar el resto del contenedor.
RUN useradd --system --uid 1001 api
COPY --from=build /app/target/api-*.jar app.jar
USER api
ENV SPRING_PROFILES_ACTIVE=prod
# El plan gratis de Render da 512 MB y una fracción de CPU:
# - MaxRAMPercentage: la JVM usa hasta el 70 % de la memoria del contenedor para objetos; el
#   resto queda para el código compilado, los hilos y el propio Java.
# - UseSerialGC: el recolector de basura más sencillo, el que menos memoria y CPU usa.
# - TieredStopAtLevel=1: compila rápido en lugar de optimizar mucho. Arranca antes, que es lo que
#   importa cuando la API despierta tras dormirse.
ENV JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=70 -XX:+UseSerialGC -XX:TieredStopAtLevel=1 -Xss512k"
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "app.jar"]
