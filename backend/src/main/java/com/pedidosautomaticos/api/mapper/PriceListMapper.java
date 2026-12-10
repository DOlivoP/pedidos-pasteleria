package com.pedidosautomaticos.api.mapper;

import com.pedidosautomaticos.api.dto.price.CakePerPersonDto;
import com.pedidosautomaticos.api.dto.price.DecorationPricesDto;
import com.pedidosautomaticos.api.dto.price.ExtraOptionDto;
import com.pedidosautomaticos.api.dto.price.FlavorOptionDto;
import com.pedidosautomaticos.api.dto.price.PriceListDto;
import com.pedidosautomaticos.api.model.CakeShape;
import com.pedidosautomaticos.api.model.DecorationLevel;
import com.pedidosautomaticos.api.model.PriceList;
import com.pedidosautomaticos.api.model.PriceOption;
import com.pedidosautomaticos.api.model.PriceOptionKind;
import java.util.ArrayList;
import java.util.List;
import org.springframework.stereotype.Component;

/** Convierte la lista de precios entre la entidad (columnas y filas) y el JSON de la app. */
@Component
public class PriceListMapper {

    public PriceListDto toDto(PriceList list) {
        return new PriceListDto(
                new CakePerPersonDto(list.cakePerPerson(CakeShape.ROUND), list.cakePerPerson(CakeShape.SHEET)),
                list.getExtraTier(),
                list.getCupcake(),
                list.getIndividual(),
                list.options(PriceOptionKind.FLAVOR).stream().map(o -> new FlavorOptionDto(o.name(), o.amount())).toList(),
                list.options(PriceOptionKind.FILLING).stream().map(o -> new FlavorOptionDto(o.name(), o.amount())).toList(),
                new DecorationPricesDto(
                        list.decoration(DecorationLevel.SIMPLE),
                        list.decoration(DecorationLevel.MEDIUM),
                        list.decoration(DecorationLevel.ELABORATE)),
                list.options(PriceOptionKind.EXTRA).stream().map(o -> new ExtraOptionDto(o.name(), o.amount())).toList(),
                list.getDelivery());
    }

    /** Sabores, rellenos y extras en una sola lista, en el orden en que se guardan. */
    public List<PriceOption> toOptions(PriceListDto dto) {
        List<PriceOption> options = new ArrayList<>();
        dto.flavors().forEach(f -> options.add(new PriceOption(PriceOptionKind.FLAVOR, f.name(), f.extraPerPortion())));
        dto.fillings().forEach(f -> options.add(new PriceOption(PriceOptionKind.FILLING, f.name(), f.extraPerPortion())));
        dto.extras().forEach(e -> options.add(new PriceOption(PriceOptionKind.EXTRA, e.name(), e.price())));
        return options;
    }
}
