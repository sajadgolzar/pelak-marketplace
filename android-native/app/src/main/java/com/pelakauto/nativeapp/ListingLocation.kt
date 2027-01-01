package com.pelakauto.nativeapp

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.ui.text.input.ImeAction
import kotlinx.coroutines.delay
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

internal fun uniqueExactLocation(query:String,values:List<String>):String? {
    val key=locationKey(query)
    if(key.isBlank())return null
    return values.distinct().singleOrNull{locationKey(it)==key}
}
// A complete exact value that is also a prefix of a longer valid option must
// not yank the keyboard away. Done/dismiss still commits the unique exact value.
internal fun unambiguousLocationAutoCommit(query:String,values:List<String>):String? {
    val exact=uniqueExactLocation(query,values)?:return null
    val key=locationKey(exact)
    return exact.takeUnless{values.any{other->locationKey(other).let{it!=key&&it.startsWith(key)}}}
}
@Composable
internal fun RequiredLocationPicker(label: String, selected: String, values: List<String>,
    enabled: Boolean, tag: String, onSelect: (String) -> Unit) {
    var open by remember { mutableStateOf(false) }
    var query by remember { mutableStateOf("") }
    val selectLatest by rememberUpdatedState(onSelect)
    fun commitOrClose(){
        if(enabled)uniqueExactLocation(query,values)?.let(selectLatest)
        open=false
    }
    LaunchedEffect(open,query,values,enabled){
        if(open&&enabled){
            val exact=unambiguousLocationAutoCommit(query,values)
            if(exact!=null){delay(300);selectLatest(exact);open=false}
        }
    }
    OutlinedButton(onClick={query="";open=true},enabled=enabled,modifier=Modifier.fillMaxWidth()
        .heightIn(min=48.dp).testTag(tag)) {
        Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.SpaceBetween) {
            Row {Text(label);Text(" *",color=Color(0xFFC62828))}
            Text(selected.ifBlank{"انتخاب کنید"})
        }
    }
    if(open) AlertDialog(onDismissRequest=::commitOrClose,title={Text("انتخاب $label")},
        text={
            Column(verticalArrangement=Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(query,{query=it},label={Text("جستجوی $label")},singleLine=true,
                    keyboardOptions=KeyboardOptions(imeAction=ImeAction.Done),keyboardActions=KeyboardActions(onDone={commitOrClose()}),
                    modifier=Modifier.fillMaxWidth().testTag(tag+"-search"))
                val matches=values.filter { locationKey(query) in locationKey(it) }
                if(matches.isEmpty())Text("موردی پیدا نشد")
                LazyColumn(Modifier.fillMaxWidth().heightIn(max=300.dp)) {
                    items(matches,key={it}) { value ->
                        TextButton(onClick={if(enabled)selectLatest(value);open=false},modifier=Modifier.fillMaxWidth()
                            .testTag(tag+"-item-"+value)) {Text(value)}
                    }
                }
            }
        },confirmButton={TextButton(onClick=::commitOrClose){Text(if(uniqueExactLocation(query,values)!=null)"تأیید" else "بستن")}})
}

internal fun requiredFieldLabel(label:String,required:Boolean)=buildAnnotatedString {
    append(label)
    if(required)withStyle(SpanStyle(color=Color(0xFFC62828))){append(" *")}
}
