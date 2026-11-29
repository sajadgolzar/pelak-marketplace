package com.pelakauto.nativeapp

import android.net.Uri
import java.math.BigDecimal

internal data class ListingFilters(
    val brand: String = "", val city: String = "", val minYear: String = "", val maxYear: String = "",
    val minMileage: String = "", val maxMileage: String = "", val minPrice: String = "", val maxPrice: String = "",
    val currency: String = "IRR", val status: String = "همه", val negotiable: Boolean = false,
    val photos: Boolean = false, val sort: String = "جدیدترین",
    val specs: VehicleSpecFilters = VehicleSpecFilters()
) {
    fun parameters(): String = buildString {
        fun clean(value: String) = value.map { it.digitToIntOrNull()?.digitToChar() ?: it }.joinToString("")
        fun text(value: String) = Uri.encode(value.replace(Regex("[^\\p{L}\\p{N} \\-]"), "").trim().take(80))
        fun bound(field: String, op: String, value: String, multiplier: BigDecimal = BigDecimal.ONE) {
            val number = clean(value).toBigDecimalOrNull()
            if (number != null && number >= BigDecimal.ZERO) append("&$field=$op.${number.multiply(multiplier).toPlainString()}")
        }
        if (brand.isNotBlank()) {
            val value = text(brand)
            append("&or=(make.ilike.*$value*,model.ilike.*$value*,trim.ilike.*$value*,title.ilike.*$value*)")
        }
        if (city.isNotBlank()) {
            val value = text(city)
            append("&or=(city.ilike.*$value*,country.ilike.*$value*)")
        }
        bound("year", "gte", minYear); bound("year", "lte", maxYear)
        bound("mileage_km", "gte", minMileage); bound("mileage_km", "lte", maxMileage)
        val currencyActive = minPrice.isNotBlank() || maxPrice.isNotBlank() || sort in listOf("ارزان‌ترین", "گران‌ترین")
        if (currencyActive) {
            append("&currency=eq.${currency.takeIf { it in listOf("IRR","USD","EUR","AED","OMR","GEL") } ?: "IRR"}")
            val factor = if (currency == "IRR") BigDecimal.TEN else BigDecimal.ONE
            bound("price", "gte", minPrice, factor); bound("price", "lte", maxPrice, factor)
        }
        if (status in listOf("ready","abroad","in_transit","customs")) append("&vehicle_status=eq.$status")
        append(specs.parameters())
        if (negotiable) append("&price_negotiable=eq.true")
        if (photos) append("&image_paths=neq.%7B%7D")
        val order = when (sort) {
            "ارزان‌ترین" -> "price.asc.nullslast"
            "گران‌ترین" -> "price.desc.nullslast"
            "کم‌کارکردترین" -> "mileage_km.asc.nullslast"
            "جدیدترین مدل" -> "year.desc"
            else -> "created_at.desc"
        }
        append("&order=$order,id.desc")
    }
}

internal data class VehicleSpecFilters(
    val minCc: String = "", val maxCc: String = "", val minHp: String = "", val maxHp: String = "",
    val body: String = "", val technical: String = "", val comprehensive: String = "", val thirdParty: String = ""
) {
    private fun number(raw: String) = normalizedSpecNumber(raw).toBigDecimalOrNull()
    fun valid(): Boolean =
        validVehicleNumbers(normalizedSpecNumber(minCc), normalizedSpecNumber(minHp)) &&
        validVehicleNumbers(normalizedSpecNumber(maxCc), normalizedSpecNumber(maxHp)) &&
        (number(minCc)?.let { lo -> number(maxCc)?.let { lo <= it } } ?: true) &&
        (number(minHp)?.let { lo -> number(maxHp)?.let { lo <= it } } ?: true)
    private fun choices() = listOf(
        Triple("body_condition", body, BodyConditions),
        Triple("technical_condition", technical, TechnicalConditions),
        Triple("comprehensive_insurance", comprehensive, InsuranceConditions),
        Triple("third_party_insurance", thirdParty, InsuranceConditions))
    fun parameters(): String = buildString {
        if (!valid()) { append("&id=is.null"); return@buildString }
        fun bound(field: String, op: String, value: String) {
            number(value)?.let { append("&$field=$op.${it.toPlainString()}") }
        }
        bound("engine_cc", "gte", minCc); bound("engine_cc", "lte", maxCc)
        bound("engine_power_hp", "gte", minHp); bound("engine_power_hp", "lte", maxHp)
        val unknown = mutableListOf<String>()
        for ((field, value, allowed) in choices()) {
            if (value == "unknown") unknown += "or($field.eq.unknown,$field.is.null)"
            else if (value in allowed) append("&$field=eq.$value")
        }
        if (unknown.isNotEmpty()) append("&and=(${unknown.joinToString(",")})")
    }
    fun matches(spec: VehicleCondition): Boolean {
        if (!valid()) return false
        fun bound(raw: String, value: BigDecimal?, min: Boolean): Boolean {
            if (raw.isBlank()) return true
            val limit = number(raw) ?: return false
            return value != null && if (min) value >= limit else value <= limit
        }
        fun choice(filter: String, value: String?, allowed: Map<String,String>): Boolean =
            when {
                filter == "unknown" -> value == null || value == "unknown"
                filter !in allowed -> true
                else -> filter == value
            }
        val cc = spec.engineCc?.toBigDecimal()
        val hp = spec.powerHp?.toBigDecimalOrNull()
        return bound(minCc,cc,true) && bound(maxCc,cc,false) &&
            bound(minHp,hp,true) && bound(maxHp,hp,false) &&
            choice(body,spec.body,BodyConditions) && choice(technical,spec.technical,TechnicalConditions) &&
            choice(comprehensive,spec.comprehensive,InsuranceConditions) && choice(thirdParty,spec.thirdParty,InsuranceConditions)
    }
}
