import sys,glob,os,re
root=os.path.dirname(os.path.abspath(__file__))
src=os.path.join(root,'src')
out=os.path.join(root,'..','dist')
os.makedirs(out,exist_ok=True)
css=open(os.path.join(src,'00_style.css'),encoding='utf-8').read()
js=''.join(open(f,encoding='utf-8').read()+'\n' for f in sorted(glob.glob(os.path.join(src,'0[1-7]*_*.js'))))
logo=open(os.path.join(root,'logo_ivory.b64'),encoding='utf-8').read().strip()
if not logo.startswith('data:'): logo='data:image/png;base64,'+logo
js=js.replace('__LOGO_IVORY__',logo)
URL='https://mbhouzjmiglhnukpuyco.supabase.co'
KEY='sb_publishable_AZbWIxWa9CmVVTCAhhuP6A_DsUAljhx'
SBJS='vendor/supabase-2.119.0.js'
import shutil
os.makedirs(os.path.join(out,'vendor'),exist_ok=True)
shutil.copy(os.path.join(root,'vendor','supabase-2.119.0.js'),os.path.join(out,'vendor','supabase-2.119.0.js'))
# logos para os e-mails (usadas pelos modelos do alvo-mail)
import base64
os.makedirs(os.path.join(out,'brand'),exist_ok=True)
for n in ('ivory','positive'):
  open(os.path.join(out,'brand','logo-%s.png'%n),'wb').write(base64.b64decode(open(os.path.join(root,'logo_%s.b64'%n)).read().strip()))
# app instalável (PWA): manifesto, ícones e service worker
for n in os.listdir(os.path.join(root,'pwa')):
  shutil.copy(os.path.join(root,'pwa',n),os.path.join(out,n))
ICONS=open(os.path.join(root,'vendor','icons.js'),encoding='utf-8').read()
import time
BUILD=time.strftime('%Y%m%d%H%M%S')
html='''<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<title>ALVO · Plataforma Comercial</title>
<link rel="manifest" href="/manifest.json"><meta name="theme-color" content="#06261F"><link rel="icon" type="image/png" href="/icon-192.png"><link rel="apple-touch-icon" href="/apple-touch-icon.png"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="ALVO CRM"><meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<link rel="preconnect" href="'''+URL+'''" crossorigin><link rel="preload" href="'''+SBJS+'''" as="script"><link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Bebas+Neue&family=Montserrat:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>
'''+css+'''
</style>
</head>
<body data-mode="comando">
<div id="app"></div>
<div id="pops"></div>
<div class="scrim" id="scrim"></div>
<aside class="drawer" id="drawer" role="dialog" aria-label="Detalhes"></aside>
<div class="modal" id="modal"></div>
<div class="toasts" id="toasts" aria-live="polite"></div>
<script>window.__BUILD="'''+BUILD+'''";window.__LIVE=true;window.__CFG={url:"'''+URL+'''",key:"'''+KEY+'''"};</script>
<script>
'''+ICONS+'''</script>
<script src="'''+SBJS+'''"></script>
<script>
'''+js+'''
</script>
<script>if('serviceWorker' in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('/sw.js').catch(()=>{}));</script>
</body>
</html>
'''
open(os.path.join(out,'index.html'),'w',encoding='utf-8').write(html)
open(os.path.join(out,'_headers'),'w',encoding='utf-8').write('''/*
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=()
  Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self' '''+URL+'''; frame-ancestors 'none'; base-uri 'self'; form-action 'self'
/vendor/*
  Cache-Control: public, max-age=31536000, immutable
''')
print('ok',len(html)//1024,'KB')
