package com.pedidosautomaticos.api.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.pedidosautomaticos.api.TestcontainersConfiguration;
import com.pedidosautomaticos.api.model.Photo;
import com.pedidosautomaticos.api.model.Shop;
import com.pedidosautomaticos.api.repository.PhotoRepository;
import com.pedidosautomaticos.api.repository.ShopRepository;
import com.pedidosautomaticos.api.storage.PhotoStorage;
import com.pedidosautomaticos.api.storage.StoredFileNotFoundException;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Que el almacenamiento y la base no se desacomoden: los archivos se borran solo cuando se sabe
 * cómo terminó la transacción. Contra PostgreSQL y SeaweedFS en Docker.
 */
@SpringBootTest
@Import(TestcontainersConfiguration.class)
class PhotoFilesIntegrationTest {

    private static final byte[] JPEG = {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0, 1, 2, 3};

    @Autowired
    private PhotoService photoService;

    @Autowired
    private PhotoRepository photos;

    @Autowired
    private ShopRepository shops;

    @Autowired
    private PhotoStorage storage;

    @Autowired
    private TransactionTemplate transaction;

    @Autowired
    private TestcontainersConfiguration.DatabaseCleaner database;

    private UUID shopId;

    @BeforeEach
    void setUp() {
        database.clean();
        shopId = shops.save(new Shop("Pastelería de prueba", "prueba", ZoneId.of("America/Mexico_City"))).getId();
    }

    @Test
    void siLaTransaccionSeDeshaceElArchivoSubidoSeBorra() {
        String key = transaction.execute(status -> {
            Photo photo = photoService.storeAttached(shopId, JPEG);
            // El archivo ya está en el almacenamiento mientras la transacción sigue abierta.
            assertThat(storage.get(photo.getStorageKey())).isEqualTo(JPEG);
            status.setRollbackOnly();
            return photo.getStorageKey();
        });

        assertThat(photos.count()).isZero();
        assertThatThrownBy(() -> storage.get(key)).isInstanceOf(StoredFileNotFoundException.class);
    }

    @Test
    void alDescartarUnaFotoElArchivoSeBorraHastaElCommit() {
        Photo photo = transaction.execute(status -> photoService.storeAttached(shopId, JPEG));

        transaction.executeWithoutResult(status -> {
            photoService.discard(photo.getId());
            // Todavía no se confirma: si algo fallara aquí, la fila volvería y su archivo debe seguir.
            assertThat(storage.get(photo.getStorageKey())).isEqualTo(JPEG);
        });

        assertThat(photos.findById(photo.getId())).isEmpty();
        assertThatThrownBy(() -> storage.get(photo.getStorageKey())).isInstanceOf(StoredFileNotFoundException.class);
    }

    @Test
    void laLimpiezaBorraSoloLasFotosSinUsarDeMasDeUnDia() {
        Photo old = savePhoto(Instant.now().minus(Duration.ofDays(2)), false);
        Photo recent = savePhoto(Instant.now().minus(Duration.ofHours(2)), false);
        Photo oldButUsed = savePhoto(Instant.now().minus(Duration.ofDays(2)), true);

        assertThat(photoService.deleteUnused()).isEqualTo(1);

        assertThat(photos.findAll()).extracting(Photo::getId).containsExactlyInAnyOrder(recent.getId(), oldButUsed.getId());
        assertThatThrownBy(() -> storage.get(old.getStorageKey())).isInstanceOf(StoredFileNotFoundException.class);
        assertThat(storage.get(recent.getStorageKey())).isEqualTo(JPEG);
    }

    private Photo savePhoto(Instant createdAt, boolean attached) {
        String key = "shops/" + shopId + "/" + UUID.randomUUID();
        storage.put(key, JPEG, "image/jpeg");
        Photo photo = new Photo(shopId, key, "image/jpeg", JPEG.length, createdAt);
        if (attached) {
            photo.attach();
        }
        return photos.save(photo);
    }
}
