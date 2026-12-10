package com.pedidosautomaticos.api.service;

import com.pedidosautomaticos.api.dto.shop.ShopResponse;
import com.pedidosautomaticos.api.exception.NotFoundException;
import com.pedidosautomaticos.api.model.Shop;
import com.pedidosautomaticos.api.repository.ShopRepository;
import com.pedidosautomaticos.api.security.CurrentUserProvider;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class ShopService {

    private final ShopRepository shops;
    private final CurrentUserProvider currentUser;

    public ShopService(ShopRepository shops, CurrentUserProvider currentUser) {
        this.shops = shops;
        this.currentUser = currentUser;
    }

    /** La pastelería de quien hace la petición. */
    public ShopResponse mine() {
        Shop shop = shops.findById(currentUser.get().shopId())
                .orElseThrow(() -> new NotFoundException("No encontramos tu pastelería."));
        return new ShopResponse(shop.getId(), shop.getName(), shop.getSlug());
    }
}
