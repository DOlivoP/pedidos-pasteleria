package com.pedidosautomaticos.api;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

/** @EnableScheduling activa las tareas con @Scheduled, como la limpieza de fotos de cada noche. */
@SpringBootApplication
@EnableScheduling
public class PedidosApplication {

	public static void main(String[] args) {
		SpringApplication.run(PedidosApplication.class, args);
	}

}
