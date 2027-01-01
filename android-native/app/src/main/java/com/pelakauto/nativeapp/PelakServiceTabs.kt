package com.pelakauto.nativeapp

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

// Enabled only after the parent verifies the actual corresponding public web release.
// This native surface matches the approved initial service scope, not simulated transactions.
internal enum class PelakServiceTab(val title:String,val trial:Boolean){MARKET("آگهی‌ها",false),TAXI("پلاک تاکسی",true),FOOD("پلاک فود",true),MAP("پلاک مپ",false)}
internal fun choosePelakServiceTab(tab:PelakServiceTab,onChoose:(PelakServiceTab)->Unit,onMap:()->Unit){
    onChoose(tab)
    if(tab==PelakServiceTab.MAP)onMap()
}
@Composable internal fun PelakServiceTabs(active:PelakServiceTab,onChoose:(PelakServiceTab)->Unit,onMap:()->Unit){
    Row(Modifier.fillMaxWidth().background(Color.White).padding(horizontal=8.dp,vertical=5.dp),horizontalArrangement=Arrangement.spacedBy(4.dp)){
        PelakServiceTab.entries.forEach{item->
            val selected=item==active
            Surface(modifier=Modifier.weight(1f).height(43.dp).testTag("pelak-service-"+item.name).semantics{this.selected=selected}.clickable{choosePelakServiceTab(item,onChoose,onMap)},
                shape=RoundedCornerShape(8.dp),color=if(selected)Color(0xFFE0F5F4) else Color(0xFFF5F6F7)){
                Column(Modifier.fillMaxSize(),horizontalAlignment=Alignment.CenterHorizontally,verticalArrangement=Arrangement.Center){
                    Text(item.title,fontSize=11.sp,fontWeight=if(selected)FontWeight.Bold else FontWeight.Medium,color=if(selected)Color(0xFF087D83) else Color(0xFF536070),maxLines=1)
                    if(item.trial)Text("آزمایشی",fontSize=9.sp,color=Color(0xFF557F82),maxLines=1)
                }
            }
        }
    }
}
@Composable internal fun PelakServicePanel(service:PelakServiceTab,onBack:()->Unit,onMap:()->Unit){
    Column(Modifier.fillMaxSize().padding(20.dp).testTag("pelak-service-panel-"+service.name),verticalArrangement=Arrangement.spacedBy(14.dp)){
        Text(service.title,style=MaterialTheme.typography.headlineSmall,fontWeight=FontWeight.Bold)
        when(service){
            PelakServiceTab.MAP->{Text("پلاک‌مپ مستقل در وب رسمی پلاک باز می‌شود. انتخاب مبدأ و مقصد، مسیر خیابانی و راهنمای سفر در دسترس هستند.");Button(onClick=onMap,modifier=Modifier.fillMaxWidth().testTag("pelak-map-open")){Text("باز کردن نقشهٔ پلاک")}}
            PelakServiceTab.TAXI->Text("پلاک تاکسی در مرحلهٔ آزمایشی است. درخواست سفر و پرداخت واقعی هنوز فعال نیست.")
            PelakServiceTab.FOOD->Text("پلاک فود در مرحلهٔ آزمایشی است. ثبت سفارش و پرداخت واقعی هنوز فعال نیست.")
            PelakServiceTab.MARKET->Unit
        }
        OutlinedButton(onClick=onBack,modifier=Modifier.fillMaxWidth()){Text("بازگشت به آگهی‌ها")}
    }
}
