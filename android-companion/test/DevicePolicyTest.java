package com.jarvis.devicecompanion;
public final class DevicePolicyTest {
  private static void ok(boolean b) { if(!b) throw new AssertionError(); }
  private static void reject(String s){try{DevicePolicy.tailnetOrigin(s);throw new AssertionError();}catch(IllegalArgumentException expected){}}
  public static void main(String[] args) {
    ok("https://pc.private-tailnet.ts.net".equals(DevicePolicy.tailnetOrigin("https://PC.private-tailnet.ts.net:443/").toString()));
    for(String s:new String[]{"http://pc.tail.ts.net","https://pc.tail.ts.net.attacker.com","https://pc.tail.ts.net@evil.org","https://pc.tail.ts.net:4174","https://pc.tail.ts.net/bridge","https://pc.tail.ts.net?query","https://pc.tail.ts.net/#frag","https://pc..tail.ts.net","https://127.0.0.1","https://tail.ts.net","https://pc.tail.ts.net\\evil.org"}) reject(s);
    for(String app:new String[]{"chrome","youtube","calculator","settings"})ok(DevicePolicy.allowed("open_app",app));
    ok(!DevicePolicy.allowed("open_app","com.attacker.app"));
    ok(!DevicePolicy.allowed("shell","settings"));
    ok(DevicePolicy.allowed("open_url","https://www.google.com/search?q=example"));
    for(String value:new String[]{"file:///etc/passwd","intent://settings","javascript:alert(1)","http://google.com","https://user@domain.com","https://example.com:81/","https://example.com\\@evil.com","https://"})ok(!DevicePolicy.allowed("open_url",value));
    java.net.URI trusted=DevicePolicy.tailnetOrigin("https://pc.private-tailnet.ts.net"); ok(DevicePolicy.sameOrigin(trusted,"https://pc.private-tailnet.ts.net:443/bridge/test?a=b#c")); for(String u:new String[]{"wss://pc.private-tailnet.ts.net/bridge","https://pc.private-tailnet.ts.net.evil.com","https://other.private-tailnet.ts.net","https://user@pc.private-tailnet.ts.net","https://pc.private-tailnet.ts.net:5173","file:///etc/passwd","content://app/file","javascript:alert(1)","blob:https://pc.private-tailnet.ts.net/file","data:text/html,x"})ok(!DevicePolicy.sameOrigin(trusted,u)); ok(DevicePolicy.safeToken("123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef0"));
    ok(!DevicePolicy.safeToken("bad-token"));
    ok(DevicePolicy.safeId("12345678-1234-1234-abcd-123456789abe"));
    ok(!DevicePolicy.safeId("poll/session"));
    ok(DevicePolicy.NEXT.equals("/bridge/jarvis-device/next"));
    System.out.println("DevicePolicy tests passed");
  }
}

