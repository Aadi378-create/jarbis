package com.jarvis.devicecompanion;
import android.app.Activity;
import android.app.KeyguardManager;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import android.provider.Settings;
import android.text.InputType;
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import org.json.JSONObject;
import java.io.InputStream;
import java.io.ByteArrayOutputStream;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashSet;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import javax.net.ssl.HttpsURLConnection;

public final class MainActivity extends Activity {
    private static final int CONFIRM = 99;
    private static final String STORE = "jarvis_pairing";
    private static final String KEY = "jarvis-pairing-v1";
    private final Handler ui = new Handler(Looper.getMainLooper());
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private final LinkedHashSet<String> handled = new LinkedHashSet<>();
    private EditText originInput, tokenInput;
    private TextView status;
    private Button connect;
    private KeyguardManager lock;
    private PowerManager power;
    private Session session, pending, saved;
    private boolean resumed, polling, enrolling;
    private int epoch;
    private final Runnable tick = this::poll;
    private static final class Session {
        final URI origin; final String token;
        Session(URI o, String t) { origin=o; token=t; }
    }
    @Override public void onCreate(Bundle b) {
        super.onCreate(b);
        getWindow().setFlags(WindowManager.LayoutParams.FLAG_SECURE, WindowManager.LayoutParams.FLAG_SECURE);
        lock=getSystemService(KeyguardManager.class);
        power=getSystemService(PowerManager.class);
        LinearLayout box=new LinearLayout(this);box.setOrientation(LinearLayout.VERTICAL);
        int pad=(int)(24*getResources().getDisplayMetrics().density);
        box.setPadding(pad,pad,pad,pad);
        TextView title=new TextView(this);title.setText("Jarvis Companion");title.setTextSize(27);box.addView(title);
        TextView caption=new TextView(this);
        caption.setText("Connect only to your own Jarvis Tailscale endpoint. Requests run only while this app is open, focused and the phone is unlocked. Pair once. The pairing is saved on this phone until you forget it.");
        caption.setPadding(0,pad/2,0,pad/2);box.addView(caption);
        originInput=new EditText(this);originInput.setSaveEnabled(false);originInput.setSingleLine(true);
        originInput.setInputType(InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_URI);
        originInput.setHint("https://laptop.your-tailnet.ts.net");originInput.setText(getSharedPreferences("jarvis_origin", MODE_PRIVATE).getString("verified", ""));box.addView(originInput);
        tokenInput=new EditText(this);tokenInput.setSaveEnabled(false);tokenInput.setSingleLine(true);
        tokenInput.setInputType(InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_PASSWORD|InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS);
        tokenInput.setHint("Device pairing token");box.addView(tokenInput);
        connect=new Button(this);connect.setText("Pair and listen");box.addView(connect);
        connect.setOnClickListener(v->{
            if(session!=null){setPaused(true);stop("Paused. Your pairing is still saved.");}
            else if(saved!=null){session=saved;epoch++;setPaused(false);connect.setText("Pause control");schedule(0);}
            else pair();
        });
        Button forget=new Button(this);forget.setText("Forget pairing");box.addView(forget);
        forget.setOnClickListener(v->{
            saved=null;stop("Pairing forgotten on this phone.");tokenInput.setText("");
            getSharedPreferences(STORE,MODE_PRIVATE).edit().clear().apply();
            try{KeyStore ks=KeyStore.getInstance("AndroidKeyStore");ks.load(null);ks.deleteEntry(KEY);}catch(Exception ignored){}
        });Button assistant=new Button(this);assistant.setText("Open Jarvis Assistant");assistant.setOnClickListener(v->openAssistant(assistant));box.addView(assistant);
        status=new TextView(this);status.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        status.setText("Not paired");status.setPadding(0,pad/2,0,0);box.addView(status);
        ScrollView page=new ScrollView(this);page.addView(box);
        page.setOnApplyWindowInsetsListener((v,insets)->{
            page.setPadding(insets.getSystemWindowInsetLeft(),insets.getSystemWindowInsetTop(),
                insets.getSystemWindowInsetRight(),insets.getSystemWindowInsetBottom());
            return insets;
        });
        setContentView(page);
        if(lock!=null && lock.isDeviceSecure()){
            try{
                saved=loadPairing();
                if(saved!=null){
                    originInput.setText(saved.origin.toString());

                    if(!getSharedPreferences(STORE,MODE_PRIVATE).getBoolean("paused",false)){
                        session=saved;connect.setText("Pause control");status.setText("Saved pairing. Waiting for laptop.");
                    }else{connect.setText("Resume control");status.setText("Paired. Control is paused.");}
                }
            }catch(Exception ignored){status.setText("Saved pairing could not be opened. Pair again.");}
        }
    }
    private void setPaused(boolean value){
        if(saved!=null)getSharedPreferences(STORE,MODE_PRIVATE).edit().putBoolean("paused",value).apply();
    }
    private SecretKey pairingKey(boolean create) throws Exception {
        KeyStore ks=KeyStore.getInstance("AndroidKeyStore");ks.load(null);
        if(ks.containsAlias(KEY))return (SecretKey)ks.getKey(KEY,null);
        if(!create)throw new IllegalStateException();
        KeyGenerator generator=KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore");
        KeyGenParameterSpec.Builder spec=new KeyGenParameterSpec.Builder(KEY,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE);
        if(android.os.Build.VERSION.SDK_INT>=28)spec.setUnlockedDeviceRequired(true);
        generator.init(spec.build());return generator.generateKey();
    }
    private Session loadPairing() throws Exception {
        android.content.SharedPreferences prefs=getSharedPreferences(STORE,MODE_PRIVATE);
        if(!prefs.contains("token"))return null;
        URI origin=DevicePolicy.tailnetOrigin(prefs.getString("origin",""));
        Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.DECRYPT_MODE,pairingKey(false),new GCMParameterSpec(128,Base64.decode(prefs.getString("iv",""),Base64.NO_WRAP)));
        cipher.updateAAD(origin.toString().getBytes(StandardCharsets.UTF_8));
        String value=new String(cipher.doFinal(Base64.decode(prefs.getString("token",""),Base64.NO_WRAP)),StandardCharsets.UTF_8);
        if(!DevicePolicy.safeToken(value))throw new IllegalStateException();
        return new Session(origin,value);
    }
    private void persistPairing(Session current) throws Exception {
        Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE,pairingKey(true));
        cipher.updateAAD(current.origin.toString().getBytes(StandardCharsets.UTF_8));
        byte[] sealed=cipher.doFinal(current.token.getBytes(StandardCharsets.UTF_8));
        if(!getSharedPreferences(STORE,MODE_PRIVATE).edit().putString("origin",current.origin.toString())
            .putString("iv",Base64.encodeToString(cipher.getIV(),Base64.NO_WRAP))
            .putString("token",Base64.encodeToString(sealed,Base64.NO_WRAP)).putBoolean("paused",false).commit())throw new IllegalStateException();
    }
    private void openAssistant(Button button){
        final URI target;
        try{target=DevicePolicy.tailnetOrigin(originInput.getText().toString());}
        catch (IllegalArgumentException e){status.setText("Enter your own Jarvis HTTPS Tailscale origin.");return;}
        button.setEnabled(false);
        status.setText("Checking Jarvis over private HTTPS…");
        worker.execute(()->{
            boolean verified=false;
            HttpsURLConnection c=null;
            try{
                c=(HttpsURLConnection)target.resolve("/bridge/health").toURL().openConnection();
                c.setInstanceFollowRedirects(false);c.setConnectTimeout(3200);c.setReadTimeout(3200);
                c.setUseCaches(false);c.setRequestProperty("Accept","application/json");
                String type=c.getContentType();
                if(c.getResponseCode()==200 && type!=null && type.toLowerCase(java.util.Locale.ROOT).startsWith("application/json")){
                    try(InputStream in=c.getInputStream();ByteArrayOutputStream out=new ByteArrayOutputStream()){
                        byte[] b=new byte[512];for(int n;(n=in.read(b))>=0;){if(out.size()+n>4096)throw new IllegalStateException();out.write(b,0,n);}
                        JSONObject info=new JSONObject(new String(out.toByteArray(),StandardCharsets.UTF_8));
                        verified=Boolean.TRUE.equals(info.opt("ok")) && info.opt("tts") instanceof Boolean && info.opt("stt") instanceof Boolean;
                    }
                }
            }catch(Exception e){ /* Show a generic status, never the endpoint response. */ }
            finally{if(c!=null)c.disconnect();}
            final boolean ok=verified;
            ui.post(()->{
                button.setEnabled(true);
                if(isFinishing() || isDestroyed())return;
                if(!ok){status.setText("Could not verify Jarvis. Check the HTTPS address, Windows app and Tailscale.");return;}
                if(!ready()){status.setText("Unlock and return to this app, then tap Open Jarvis Assistant.");return;}
                getSharedPreferences("jarvis_origin",MODE_PRIVATE).edit().putString("verified",target.toString()).apply();
                status.setText("Jarvis verified over private HTTPS.");
                startActivity(new Intent(this,AssistantActivity.class).putExtra("trusted_origin",target.toString()));
            });
        });
    }
    private void pair() {
        if(lock==null || !lock.isDeviceSecure()) { status.setText("Set an Android screen-lock credential first.");return; }
        try {
            URI origin=DevicePolicy.tailnetOrigin(originInput.getText().toString());
            String token=tokenInput.getText().toString().trim();
            if(!DevicePolicy.safeToken(token)) throw new IllegalArgumentException();
            Intent challenge=lock.createConfirmDeviceCredentialIntent("Pair Jarvis Companion","Confirm your Android screen lock to save this pairing on your phone.");
            if(challenge==null){status.setText("Could not confirm the Android screen lock.");return;}
            pending=new Session(origin,token);
            tokenInput.setText("");
            startActivityForResult(challenge,CONFIRM);
        } catch(IllegalArgumentException e) {status.setText("Enter a valid HTTPS Tailscale origin and device pairing token.");}
          catch(ActivityNotFoundException e){pending=null;status.setText("Android screen-lock confirmation is unavailable.");}
    }
    @Override protected void onActivityResult(int req,int result,Intent data) {
        super.onActivityResult(req,result,data);
        if(req != CONFIRM)return;
        Session next=pending;pending=null;
        if(result!=RESULT_OK || next==null){stop("Pairing not approved.");return;}
        session=next;enrolling=true;epoch++;connect.setText("Pause control");
        status.setText("Credential confirmed. Waiting for Jarvis…");schedule(0);
    }
    @Override protected void onResume(){super.onResume();resumed=true;schedule(0);}
    @Override protected void onPause(){resumed=false;epoch++;ui.removeCallbacks(tick);super.onPause();}
    @Override public void onWindowFocusChanged(boolean focused){
        super.onWindowFocusChanged(focused);
        if(focused)schedule(0);else{epoch++;ui.removeCallbacks(tick);}
    }
    @Override protected void onDestroy(){
        session=null;pending=null;epoch++;ui.removeCallbacksAndMessages(null);worker.shutdown();super.onDestroy();
    }
    private boolean ready() {
        return resumed && hasWindowFocus() && !isFinishing() && power!=null && power.isInteractive() &&
            lock!=null && lock.isDeviceSecure() && !lock.isKeyguardLocked() && !lock.isDeviceLocked();
    }
    private void stop(String message){
        session=null;pending=null;enrolling=false;epoch++;ui.removeCallbacks(tick);connect.setText(saved==null?"Pair and listen":"Resume control");status.setText(message);
    }
    private void schedule(long ms){
        ui.removeCallbacks(tick);
        if(session!=null && ready())ui.postDelayed(tick,ms);
    }
    private void poll(){
        if(session==null || !ready() || polling)return;

        final Session current=session;
        final int generation=epoch;
        polling=true;
        worker.execute(()->{
            JSONObject object=null;int state=0;
            try { object=request(current,DevicePolicy.NEXT,null); }
            catch(Rejected e) { state=1;}
            catch(Exception e) {state=2;}
            final JSONObject output=object;final int error=state;
            ui.post(()->receive(current,generation,output,error));
        });
    }
    private void receive(Session current,int generation,JSONObject envelope,int error){
        polling=false;
        if(session!=current || generation!=epoch || !ready()){schedule(600);return;}

        if(error==1){stop("Pairing rejected by Jarvis. Check the device token.");return;}
        if(error!=0){status.setText("Cannot reach Jarvis. Check Tailscale and try again.");schedule(3500);return;}
        if(enrolling){
            try{persistPairing(current);saved=current;}
            catch(Exception ignored){stop("Could not save pairing securely. Try pairing again.");return;}
            enrolling=false;
        }
        JSONObject job=envelope==null?null:envelope.optJSONObject("job");
        if(job==null){status.setText("Pairing accepted. Waiting for an action.");schedule(1200);return;}
        String id=job.optString("id", ""), action=job.optString("action",""), value=job.optString("value","");
        if(!DevicePolicy.safeId(id)){status.setText("Invalid action received.");schedule(1800);return;}
        if(handled.contains(id)){schedule(1200);return;}
        String message="Action is not supported.";
        boolean ok=false;
        if(DevicePolicy.allowed(action,value)){
            try {
                Intent launch=resolve(action,value);
                if(launch==null)message="Requested app is not available on this phone.";
                else if (session==current && generation==epoch && ready()) {
                    startActivity(launch);ok=true;message="Opened on Android.";
                } else message="Phone was locked or companion was not in front.";
            } catch(SecurityException|ActivityNotFoundException e){message="Android did not allow this action.";}
        }
        handled.add(id);if(handled.size()>128)handled.remove(handled.iterator().next());
        status.setText(message);
        final String result=message;final boolean succeeded=ok;
        worker.execute(()->{
            try {
                JSONObject body=new JSONObject();body.put("id",id);body.put("ok",succeeded);body.put("message",result);
                request(current,DevicePolicy.RESULT,body);
            } catch(Exception e) { /* No credentials, URL or server data are logged. */ }
        });
        schedule(1200);
    }
    private Intent resolve(String action,String value) {
        if("open_url".equals(action)){
            Intent i=new Intent(Intent.ACTION_VIEW, Uri.parse(value));
            i.addCategory(Intent.CATEGORY_BROWSABLE);i.setPackage("com.android.chrome");return i;
        }
        switch(value){
            case "chrome":return launch("com.android.chrome");
            case "youtube":return launch("com.google.android.youtube");
            case "settings":return new Intent(Settings.ACTION_SETTINGS);
            case "calculator":return launch("com.oneplus.calculator","com.oplus.calculator","com.coloros.calculator","com.google.android.calculator","com.android.calculator2");
            default:return null;
        }
    }
    private Intent launch(String... names){
        for(String name:names){
            Intent i=getPackageManager().getLaunchIntentForPackage(name);
            if(i!=null)return i;
        }
        return null;
    }
    private static final class Rejected extends Exception {}
    private static JSONObject request(Session s,String path,JSONObject data) throws Exception {
        HttpsURLConnection c=(HttpsURLConnection)s.origin.resolve(path).toURL().openConnection();
        try {
            c.setInstanceFollowRedirects(false);c.setConnectTimeout(3200);c.setReadTimeout(3200);
            c.setRequestProperty("Authorization","Bearer "+s.token);
            c.setRequestProperty("Accept","application/json");c.setUseCaches(false);
            if(data!=null){
                byte[] bytes=data.toString().getBytes(StandardCharsets.UTF_8);
                c.setRequestMethod("POST");c.setDoOutput(true);c.setRequestProperty("Content-Type","application/json; charset=utf-8");
                c.setFixedLengthStreamingMode(bytes.length);
                try(java.io.OutputStream out=c.getOutputStream()){out.write(bytes);}
            }
            int code=c.getResponseCode();
            if(code==401||code==403)throw new Rejected();
            if(code!=200 && !(data!=null && code==204))throw new IllegalStateException();
            if(data!=null)return null;
            String type=c.getContentType();
            if(type==null || !type.toLowerCase(java.util.Locale.ROOT).startsWith("application/json"))throw new IllegalStateException();
            try(InputStream in=c.getInputStream();ByteArrayOutputStream out=new ByteArrayOutputStream()){
                byte[] buffer=new byte[1024];
                for(int count;(count=in.read(buffer))>=0;){if(out.size()+count>16384)throw new IllegalStateException();out.write(buffer,0,count);}
                return new JSONObject(new String(out.toByteArray(),StandardCharsets.UTF_8));
            }
        }finally{c.disconnect();}
    }
}

