package com.ultimashop.ventas.repository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import jakarta.persistence.LockModeType;

import com.ultimashop.ventas.domain.Venta;

public interface VentaRepository extends JpaRepository<Venta, Long> {

    Optional<Venta> findByClaveIdempotencia(String claveIdempotencia);

    List<Venta> findAllByOrderByFechaDesc();

    List<Venta> findAllByFechaBetweenOrderByFechaDesc(Instant desde, Instant hasta);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select v from Venta v where v.id = :id")
    Optional<Venta> findByIdForUpdate(@Param("id") Long id);
}
