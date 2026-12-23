package com.jarvis.devicecompanion;

import java.net.URI;
import java.util.Locale;


final class DevicePolicy {
    static final String NEXT = "/bridge/jarvis-device/next";
    static final String RESULT = "/bridge/jarvis-device/result";
    static URI tailnetOrigin(String raw) {
        URI u = URI.create(raw.trim());
        if (!"https".equals(u.getScheme()) || u.getHost() == null || u.getRawUserInfo() != null ||
            u.getRawQuery() != null || u.getRawFragment() != null ||
            (u.getPort() != -1 && u.getPort() != 443) ||
            (u.getRawPath() != null && !u.getRawPath().isEmpty() && !"/".equals(u.getRawPath()))) throw new IllegalArgumentException();
        String h = u.getHost().toLowerCase(Locale.ROOT);
        if (!h.matches("(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\\.){2,}ts\\.net")) throw new IllegalArgumentException();
        return URI.create("https://" + h);
    }
    static boolean sameOrigin(URI expected,String raw){
        if(expected==null || raw==null || raw.indexOf('\\')!=-1)return false;
        try{
            URI u=URI.create(raw);
            return "https".equals(u.getScheme()) && u.getHost()!=null && expected.getHost().equalsIgnoreCase(u.getHost()) &&
                u.getRawUserInfo()==null && (u.getPort()==-1||u.getPort()==443);
        }catch(IllegalArgumentException e){return false;}
    }
    static boolean safeToken(String token) { return token != null && token.matches("[a-f0-9]{64}"); }
    static boolean safeId(String id) { return id != null && id.matches("[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}"); }
    static boolean safeUrl(String raw) {
        if (raw == null || raw.length() > 2048 || raw.indexOf('\\') != -1) return false;
        try {
            URI u = URI.create(raw);
            return "https".equals(u.getScheme()) && u.getHost() != null && u.getRawUserInfo() == null &&
                (u.getPort() == -1 || u.getPort() == 443);
        } catch(IllegalArgumentException e) { return false; }
    }
    static boolean allowed(String action, String value) {
        return "open_app".equals(action) ? ("chrome".equals(value) || "youtube".equals(value) || "calculator".equals(value) || "settings".equals(value)) :
            "open_url".equals(action) && safeUrl(value);
    }
}

