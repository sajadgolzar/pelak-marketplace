package com.pelakauto.nativeapp

import org.json.JSONObject
import java.math.BigDecimal

internal val BodyConditions = linkedMapOf("clean" to "سالم و بدون رنگ", "minor_paint" to "یک یا دو قطعه رنگ", "painted" to "چند قطعه یا تمام‌رنگ", "panel_replaced" to "قطعه تعویض‌شده", "accident" to "تصادفی", "unknown" to "نامشخص")
internal val TechnicalConditions = linkedMapOf("healthy" to "سالم", "needs_service" to "نیازمند سرویس", "needs_repair" to "نیازمند تعمیر", "unknown" to "نامشخص")
internal val InsuranceConditions = linkedMapOf("valid" to "دارای اعتبار", "expired" to "منقضی شده", "none" to "ندارد", "unknown" to "نامشخص")

internal data class VehicleCondition(
    val engineCc: Int? = null,
    val powerHp: String? = null,
    val body: String? = null,
    val technical: String? = null,
    val comprehensive: String? = null,
    val thirdParty: String? = null
) {
    fun applyTo(json: JSONObject): JSONObject = json
        .put("engine_cc", engineCc ?: JSONObject.NULL)
        .put("engine_power_hp", powerHp?.let { BigDecimal(it) } ?: JSONObject.NULL)
        .put("body_condition", body ?: JSONObject.NULL)
        .put("technical_condition", technical ?: JSONObject.NULL)
        .put("comprehensive_insurance", comprehensive ?: JSONObject.NULL)
        .put("third_party_insurance", thirdParty ?: JSONObject.NULL)

    fun rows(): List<Pair<String,String>> = listOf(
        "حجم موتور" to (engineCc?.let { "$it سی‌سی" } ?: "نامشخص"),
        "قدرت موتور" to (powerHp?.let { "$it اسب بخار" } ?: "نامشخص"),
        "وضعیت بدنه" to (BodyConditions[body] ?: "نامشخص"),
        "وضعیت فنی" to (TechnicalConditions[technical] ?: "نامشخص"),
        "بیمه بدنه" to (InsuranceConditions[comprehensive] ?: "نامشخص"),
        "بیمه شخص ثالث" to (InsuranceConditions[thirdParty] ?: "نامشخص")
    )
    companion object {
        fun fromJson(j: JSONObject): VehicleCondition {
            fun value(key: String) = if (j.isNull(key)) null else j.optString(key).takeIf { it.isNotBlank() }
            return VehicleCondition(value("engine_cc")?.toIntOrNull(), value("engine_power_hp"),
                value("body_condition"), value("technical_condition"), value("comprehensive_insurance"), value("third_party_insurance"))
        }
    }
}
internal fun normalizedSpecNumber(raw: String): String = raw.map {
    when (it) {
        in '۰'..'۹' -> '0' + (it - '۰')
        in '٠'..'٩' -> '0' + (it - '٠')
        '٫' -> '.'
        else -> it
    }
}.joinToString("")
internal fun validVehicleNumbers(cc: String, hp: String): Boolean =
    (cc.isBlank() || cc.toIntOrNull()?.let { it in 1..20000 } == true) &&
    (hp.isBlank() || hp.toBigDecimalOrNull()?.let { it >= BigDecimal.ONE && it <= BigDecimal("3000") && it.stripTrailingZeros().scale() <= 2 } == true)
