package com.pelakauto.nativeapp

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.withStyle
import org.json.JSONObject

internal fun parseIranLocationData(raw: String): Map<String,List<String>> {
    val data=JSONObject(raw)
    return data.keys().asSequence().associateWith { province ->
        val cities=data.getJSONArray(province)
        (0 until cities.length()).map(cities::getString).distinct()
    }.toSortedMap()
}
internal fun locationKey(value:String) = vehicleSearchKey(value)
internal fun inferredProvince(city:String,catalog:Map<String,List<String>>):String =
    catalog.filterValues { cities -> cities.any { locationKey(it)==locationKey(city) } }.keys.singleOrNull().orEmpty()
internal fun validListingLocation(country:String, province:String, city:String, catalog:Map<String,List<String>>):Boolean =
    country.isNotBlank() && ListingPhone.region(country)!=null && city.isNotBlank() &&
        (ListingPhone.region(country)!="IR" || (catalog[province]?.contains(city)==true))

@Composable
internal fun RequiredLocationPicker(label: String, selected: String, values: List<String>,
    enabled: Boolean, tag: String, onSelect: (String) -> Unit) {
    var open by remember { mutableStateOf(false) }
    var query by remember { mutableStateOf("") }
    OutlinedButton(onClick={query="";open=true},enabled=enabled,modifier=Modifier.fillMaxWidth()
        .heightIn(min=48.dp).testTag(tag)) {
        Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.SpaceBetween) {
            Row {Text(label);Text(" *",color=Color(0xFFC62828))}
            Text(selected.ifBlank{"انتخاب کنید"})
        }
    }
    if(open) AlertDialog(onDismissRequest={open=false},title={Text("انتخاب $label")},
        text={
            Column(verticalArrangement=Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(query,{query=it},label={Text("جستجوی $label")},singleLine=true,
                    modifier=Modifier.fillMaxWidth().testTag(tag+"-search"))
                val matches=values.filter { locationKey(query) in locationKey(it) }
                if(matches.isEmpty())Text("موردی پیدا نشد")
                LazyColumn(Modifier.fillMaxWidth().heightIn(max=300.dp)) {
                    items(matches,key={it}) { value ->
                        TextButton(onClick={onSelect(value);open=false},modifier=Modifier.fillMaxWidth()
                            .testTag(tag+"-item-"+value)) {Text(value)}
                    }
                }
            }
        },confirmButton={TextButton(onClick={open=false}){Text("بستن")}})
}

internal fun requiredFieldLabel(label:String,required:Boolean)=buildAnnotatedString {
    append(label)
    if(required)withStyle(SpanStyle(color=Color(0xFFC62828))){append(" *")}
}
