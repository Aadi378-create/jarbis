package com.jarvis.devicecompanion;

import android.Manifest;
import android.app.Activity;
import android.app.KeyguardManager;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.net.http.SslError;
import android.os.Bundle;
import android.os.PowerManager;
import android.speech.RecognizerIntent;
import android.view.View;
import android.view.WindowManager;
import android.webkit.PermissionRequest;
import android.webkit.ServiceWorkerClient;
import android.webkit.ServiceWorkerController;
import android.webkit.SslErrorHandler;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.io.ByteArrayInputStream;
import java.net.URI;
import java.util.ArrayList;
import java.util.Collections;
import org.json.JSONObject;

public final class AssistantActivity extends Activity {
    private static final int DICTATE=20, MIC_WEB=21, MIC_DICTATE=22;
    private URI origin;
    private WebView web;
    private LinearLayout box;
    private TextView feedback;
    private PowerManager power;
    private KeyguardManager keyguard;
    private boolean resumed, closing, dictateAfterPermission;
    private String pendingTranscript;
    private PermissionRequest pendingAudio;

    @Override public void onCreate(Bundle state){
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        power=getSystemService(PowerManager.class);keyguard=getSystemService(KeyguardManager.class);
        try{
            String requested=getIntent().getStringExtra("trusted_origin");
            origin=DevicePolicy.tailnetOrigin(requested==null?"":requested);
            String saved=getSharedPreferences("jarvis_origin",MODE_PRIVATE).getString("verified","");
            if(!origin.toString().equals(saved)){finish();return;}
        }catch(IllegalArgumentException e){finish();return;}
        box=new LinearLayout(this);box.setOrientation(LinearLayout.VERTICAL);
        box.setOnApplyWindowInsetsListener((v,i)->{v.setPadding(i.getSystemWindowInsetLeft(),i.getSystemWindowInsetTop(),i.getSystemWindowInsetRight(),i.getSystemWindowInsetBottom());return i;});
        LinearLayout bar=new LinearLayout(this);
        Button back=new Button(this);back.setText("Device controls");back.setOnClickListener(v->finish());bar.addView(back);
        Button dictate=new Button(this);dictate.setText("Dictate");dictate.setOnClickListener(v->dictateClick());bar.addView(dictate);
        Button refresh=new Button(this);refresh.setText("Reload");refresh.setOnClickListener(v->{if(front())replaceWeb();});bar.addView(refresh);
        box.addView(bar);
        feedback=new TextView(this);feedback.setText("Private Jarvis • "+origin.getHost()); feedback.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        box.addView(feedback);setContentView(box);
    }
    private boolean front(){return resumed && !closing && !isFinishing() && hasWindowFocus() && keyguard!=null && !keyguard.isKeyguardLocked() && !keyguard.isDeviceLocked() && power!=null && power.isInteractive();}
    @Override protected void onResume(){super.onResume();resumed=true;}
    @Override public void onWindowFocusChanged(boolean focus){super.onWindowFocusChanged(focus);if(focus&&front()&&origin!=null){if(dictateAfterPermission){dictateAfterPermission=false;launchVoice();}else if(web==null)replaceWeb();else addTranscript();}}
    @Override protected void onPause(){
        resumed=false;
        // No hidden WebView or microphone capture survives moving away.
        dropWeb();
        super.onPause();
    }
    @Override protected void onDestroy(){closing=true;pendingTranscript=null;dropWeb();super.onDestroy();}
    private void dropWeb(){
        PermissionRequest req=pendingAudio;pendingAudio=null;if(req!=null)req.deny();
        if(web!=null){WebView old=web;web=null;old.stopLoading();if(box!=null)box.removeView(old);old.destroy();}
    }
    private boolean trusted(String url){return DevicePolicy.sameOrigin(origin,url);}
    private WebResourceResponse deny(){return new WebResourceResponse("text/plain","UTF-8",403,"Forbidden",Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));}
    private void replaceWeb(){
        dropWeb();if(!front())return;
        WebView.setWebContentsDebuggingEnabled(false);
        WebView w=new WebView(this);web=w;
        w.setBackgroundColor(Color.BLACK);
        WebSettings s=w.getSettings();s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);s.setAllowContentAccess(false);
        s.setAllowFileAccessFromFileURLs(false);s.setAllowUniversalAccessFromFileURLs(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);s.setSafeBrowsingEnabled(true);
        s.setSupportMultipleWindows(false);s.setJavaScriptCanOpenWindowsAutomatically(false);
        s.setMediaPlaybackRequiresUserGesture(true);
        android.webkit.CookieManager.getInstance().setAcceptThirdPartyCookies(w,false);
        ServiceWorkerController sw=ServiceWorkerController.getInstance();
        sw.getServiceWorkerWebSettings().setAllowContentAccess(false);
        sw.getServiceWorkerWebSettings().setAllowFileAccess(false);
        sw.setServiceWorkerClient(new JarvisWorkers(this));
        w.setWebViewClient(new JarvisNavigation(this));
        w.setDownloadListener((u,a,d,m,c)->feedback.setText("Downloads are blocked in Jarvis Companion."));
        w.setWebChromeClient(new JarvisChrome(this));
        box.addView(w,new LinearLayout.LayoutParams(-1,0,1.0f));
        w.loadUrl(origin.toString()+"/");
    }
    static final class JarvisWorkers extends ServiceWorkerClient { private final AssistantActivity owner; JarvisWorkers(AssistantActivity owner){this.owner=owner;}
        @Override public WebResourceResponse shouldInterceptRequest(WebResourceRequest r){return owner.trusted(r.getUrl().toString())?null:owner.deny();}
    }
    static final class JarvisNavigation extends WebViewClient { private final AssistantActivity owner; JarvisNavigation(AssistantActivity owner){this.owner=owner;}
        @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){return !owner.trusted(r.getUrl().toString());}
        @Override public boolean shouldOverrideUrlLoading(WebView v,String u){return !owner.trusted(u);}
        @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest r){return owner.trusted(r.getUrl().toString())?null:owner.deny();}
        @Override public void onPageStarted(WebView v,String u,android.graphics.Bitmap icon){if(!owner.trusted(u)){v.stopLoading();owner.feedback.setText("Blocked an untrusted navigation.");}}
        @Override public void onPageFinished(WebView v,String u){if(v==owner.web&&owner.trusted(u))owner.addTranscript();}
        @Override public void onReceivedSslError(WebView v,SslErrorHandler h,SslError e){h.cancel();owner.feedback.setText("Jarvis TLS verification failed.");}
    }
    static final class JarvisChrome extends WebChromeClient { private final AssistantActivity owner; JarvisChrome(AssistantActivity owner){this.owner=owner;}
        @Override public boolean onCreateWindow(WebView v,boolean dialog,boolean gesture,android.os.Message result){return false;}
        @Override public boolean onShowFileChooser(WebView v, android.webkit.ValueCallback<Uri[]> cb, FileChooserParams p){cb.onReceiveValue(null);return true;}
        @Override public void onGeolocationPermissionsShowPrompt(String url,android.webkit.GeolocationPermissions.Callback cb){cb.invoke(url,false,false);}
        @Override public void onPermissionRequest(PermissionRequest r){owner.runOnUiThread(()->owner.audioRequest(r));}
        @Override public void onPermissionRequestCanceled(PermissionRequest r){if(owner.pendingAudio==r)owner.pendingAudio=null;}
    }
    private boolean audioOnly(PermissionRequest r){
        String[] targets=r.getResources();
        return targets!=null && targets.length==1 && PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(targets[0]);
    }
    private void audioRequest(PermissionRequest r){
        if(web==null || !front() || !trusted(r.getOrigin().toString()) || !trusted(web.getUrl()) || !audioOnly(r)){r.deny();return;}
        if(checkSelfPermission(Manifest.permission.RECORD_AUDIO)==PackageManager.PERMISSION_GRANTED){
            r.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
        } else if(pendingAudio==null) {
            pendingAudio=r;requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO},MIC_WEB);
        } else r.deny();
    }
    private void dictateClick(){
        if(!front())return;
        if(checkSelfPermission(Manifest.permission.RECORD_AUDIO)!=PackageManager.PERMISSION_GRANTED){
            requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO},MIC_DICTATE);return;
        }
        launchVoice();
    }
    private void launchVoice(){
        if(!resumed||isFinishing()||keyguard==null||keyguard.isDeviceLocked()||keyguard.isKeyguardLocked())return;
        Intent i=new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL,RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        i.putExtra(RecognizerIntent.EXTRA_PROMPT,"Speak a message for Jarvis");
        i.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS,1);
        try{startActivityForResult(i,DICTATE);}
        catch(android.content.ActivityNotFoundException e){feedback.setText("Android dictation isn't available. Use Text chat.");}
    }
    @Override public void onRequestPermissionsResult(int req,String[] permissions,int[] grants){
        super.onRequestPermissionsResult(req,permissions,grants);
        boolean granted=grants.length>0&&grants[0]==PackageManager.PERMISSION_GRANTED;
        if(req==MIC_DICTATE){if(granted){if(front())launchVoice();else dictateAfterPermission=true;}else feedback.setText("Microphone permission was not granted.");}
        if(req==MIC_WEB){
            PermissionRequest r=pendingAudio;pendingAudio=null;
            if(r==null){if(granted)feedback.setText("Microphone permission granted. Tap Jarvis voice again.");return;}
            if(granted&&front()&&web!=null&&trusted(web.getUrl())&&trusted(r.getOrigin().toString())&&audioOnly(r))
                r.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
            else r.deny();
        }
    }
    @Override protected void onActivityResult(int r,int result,Intent data){
        super.onActivityResult(r,result,data);
        if(r!=DICTATE||result!=RESULT_OK||data==null)return;
        ArrayList<String> lines=data.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
        if(lines!=null&&!lines.isEmpty()){
            String value=lines.get(0);
            if(value!=null&&!value.trim().isEmpty()){pendingTranscript=value.length()>6000?value.substring(0,6000):value;addTranscript();}
        }
    }
    private void addTranscript(){
        if(!front()||web==null||pendingTranscript==null||!trusted(web.getUrl()))return;
        WebView target=web;
        String spoken=pendingTranscript;
        pendingTranscript=null;
        String js="(function(){if(location.origin!=="+JSONObject.quote(origin.toString())+")return \"blocked\";"+
            "var s=document.querySelector('textarea[aria-label=\"Message JARVIS\"]');"+
            "if(!s){var t=document.querySelector('button.chat-toggle[aria-expanded=\"false\"]');if(t)t.click();return 'retry';}"+
            "var set=Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set;"+
            "var msg="+JSONObject.quote(spoken)+";set.call(s,((s.value?s.value+' ':'' )+msg).slice(0,12000));"+
            "s.dispatchEvent(new Event('input',{bubbles:true}));s.focus();return 'filled';})()";
        inject(target,js,spoken,0);
    }
    private void inject(WebView target,String js,String spoken,int count){
        if(!front()||web!=target||!trusted(target.getUrl())){if(pendingTranscript==null)pendingTranscript=spoken;return;}
        target.evaluateJavascript(js,value->{
            if("\"filled\"".equals(value))feedback.setText("Dictation inserted. Review it and tap Send.");
            else if(count<10)target.postDelayed(()->inject(target,js,spoken,count+1),200);
            else {pendingTranscript=spoken;feedback.setText("Open Text chat, then tap Reload to retry your dictation.");}
        });
    }
}

