import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const publicHost = process.env.JARVIS_PUBLIC_ORIGIN
  ? new URL(process.env.JARVIS_PUBLIC_ORIGIN).hostname : undefined
// One origin for the UI, HTTP APIs and WebSocket, including private HTTPS
// access from a phone. The bridge still validates the original Origin header.
const proxy = {
  '/bridge': {
    target: process.env.JARVIS_LOCAL_ONLY==='1' ? 'http://127.0.0.1:8798' : 'http://127.0.0.1:8787',
    ws: true,
    changeOrigin: true,
    rewrite: (path: string) => path.replace(/^\/bridge/, '') || '/',
  },
}
export default defineConfig({
  plugins: [react(), { name:'jarvis-private-device-csp', configurePreviewServer(server){
    if(!publicHost)return;
    const login=process.env.JARVIS_TAILSCALE_LOGIN?.trim();
    server.middlewares.use((req,res,next)=>{
      const host=(req.headers.host||'').split(':')[0];
      const forwarded=req.headers['x-forwarded-proto']==='https'||req.headers['tailscale-user-login'];
      if(host===publicHost||forwarded){
        if(!login||req.headers['tailscale-user-login']!==login){res.statusCode=403;res.end('Private Jarvis access required.');return;}
        res.setHeader('Content-Security-Policy',"connect-src 'self' wss://"+publicHost+" blob: data:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'");
      }
      next();
    });
  } }],
  server: { host: '127.0.0.1', port: Number(process.env.PORT) || 5173,
    allowedHosts: publicHost ? [publicHost] : [], proxy },
  preview: { host: '127.0.0.1', port: 5173,
    allowedHosts: publicHost ? [publicHost] : [], proxy },
  optimizeDeps: { exclude: ['kokoro-js', 'phonemizer', '@huggingface/transformers'] },
})

