//+------------------------------------------------------------------+
//| 21FX MT5 DATA BRIDGE - READ ONLY                                 |
//| Sends closed M5/M15/H1 candles and live Bid/Ask to 21FX dashboard |
//| No trading functions. No order placement.                        |
//+------------------------------------------------------------------+
#property strict
#property version   "1.00"
#property description "21FX read-only market data bridge for XAUUSD and BTCUSD"

input string InpApiUrl       = "https://21fx-live-signal.hatchable.site/api/mt5-feed";
input string InpBridgeToken  = "PASTE_THE_SAME_MT5_BRIDGE_TOKEN_HERE";
input string InpGoldSymbol   = "XAUUSDm";
input string InpBitcoinSymbol= "BTCUSDm";
input int    InpBars         = 120;
input int    InpIntervalSec  = 60;
input int    InpTimeoutMs    = 10000;

string IsoUtc(datetime value)
{
   string s=TimeToString(value,TIME_DATE|TIME_SECONDS);
   StringReplace(s,".","-");
   StringReplace(s," ","T");
   return s+"Z";
}

string TfName(ENUM_TIMEFRAMES tf)
{
   if(tf==PERIOD_M5) return "M5";
   if(tf==PERIOD_M15) return "M15";
   return "H1";
}

string Number(double value,int digits)
{
   return DoubleToString(value,digits);
}

bool SendFrame(string brokerSymbol,string canonical,ENUM_TIMEFRAMES tf)
{
   if(!SymbolSelect(brokerSymbol,true))
   {
      Print("21FX bridge: symbol unavailable: ",brokerSymbol);
      return false;
   }

   MqlTick tick;
   if(!SymbolInfoTick(brokerSymbol,tick) || tick.bid<=0 || tick.ask<tick.bid)
   {
      Print("21FX bridge: invalid quote: ",brokerSymbol);
      return false;
   }

   MqlRates rates[];
   ArraySetAsSeries(rates,false);
   int copied=CopyRates(brokerSymbol,tf,1,InpBars,rates); // closed candles only
   if(copied<60)
   {
      Print("21FX bridge: waiting for at least 60 closed bars: ",brokerSymbol," ",TfName(tf)," copied=",copied);
      return false;
   }

   int digits=(int)SymbolInfoInteger(brokerSymbol,SYMBOL_DIGITS);
   string json="{";
   json+="\"symbol\":\""+canonical+"\",";
   json+="\"broker_symbol\":\""+brokerSymbol+"\",";
   json+="\"timeframe\":\""+TfName(tf)+"\",";
   json+="\"bid\":"+Number(tick.bid,digits)+",";
   json+="\"ask\":"+Number(tick.ask,digits)+",";
   json+="\"spread\":"+Number(tick.ask-tick.bid,digits)+",";
   json+="\"broker_time\":\""+IsoUtc(TimeGMT())+"\",";
   json+="\"candles\":[";

   for(int i=0;i<copied;i++)
   {
      if(i>0) json+=",";
      json+="{";
      json+="\"time\":\""+TimeToString(rates[i].time,TIME_DATE|TIME_SECONDS)+"\",";
      json+="\"open\":"+Number(rates[i].open,digits)+",";
      json+="\"high\":"+Number(rates[i].high,digits)+",";
      json+="\"low\":"+Number(rates[i].low,digits)+",";
      json+="\"close\":"+Number(rates[i].close,digits)+",";
      json+="\"volume\":"+IntegerToString((long)rates[i].tick_volume);
      json+="}";
   }
   json+="]}";

   char post[],result[];
   StringToCharArray(json,post,0,WHOLE_ARRAY,CP_UTF8);
   ArrayResize(post,ArraySize(post)-1);
   string headers="Content-Type: application/json\r\nAuthorization: Bearer "+InpBridgeToken+"\r\n";
   string responseHeaders;
   ResetLastError();
   int status=WebRequest("POST",InpApiUrl,headers,InpTimeoutMs,post,result,responseHeaders);
   if(status!=200)
   {
      Print("21FX bridge HTTP failure. status=",status," error=",GetLastError(),
            " response=",CharArrayToString(result));
      return false;
   }
   Print("21FX bridge OK: ",canonical," ",TfName(tf)," bars=",copied,
         " response=",CharArrayToString(result));
   return true;
}

int OnInit()
{
   if(StringFind(InpBridgeToken,"PASTE_")==0 || StringLen(InpBridgeToken)<24)
   {
      Print("21FX bridge: set a valid Bridge Token in EA inputs.");
      return INIT_PARAMETERS_INCORRECT;
   }
   if(InpBars<60 || InpBars>300 || InpIntervalSec<15)
      return INIT_PARAMETERS_INCORRECT;

   EventSetTimer(InpIntervalSec);
   Print("21FX MT5 bridge initialized. READ ONLY. Add this URL to MT5 WebRequest allow-list: ",
         "https://21fx-live-signal.hatchable.site");
   return INIT_SUCCEEDED;
}

void OnDeinit(const int reason)
{
   EventKillTimer();
}

void OnTimer()
{
   SendFrame(InpGoldSymbol,"XAUUSD",PERIOD_M5);
   SendFrame(InpGoldSymbol,"XAUUSD",PERIOD_M15);
   SendFrame(InpGoldSymbol,"XAUUSD",PERIOD_H1);

   SendFrame(InpBitcoinSymbol,"BTCUSD",PERIOD_M5);
   SendFrame(InpBitcoinSymbol,"BTCUSD",PERIOD_M15);
   SendFrame(InpBitcoinSymbol,"BTCUSD",PERIOD_H1);
}

void OnTick()
{
   // Intentionally empty. This EA only publishes market data.
}
//+------------------------------------------------------------------+