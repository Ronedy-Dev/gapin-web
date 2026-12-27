import { t } from "@/i18n";

/*
 * Page montrée quand une navigation échoue faute de réseau. Autonome (aucun script ni style à télécharger)
 * et sans la moindre donnée de compte : c'est la seule page que l'appareil garde (voir public/sw.js).
 */
const page = `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${t.pwa.offlineTitle} – Gapin</title>
<style>
body{margin:0;min-height:100vh;min-height:100dvh;display:flex;align-items:center;justify-content:center;background:#fff;color:#14325c;font-family:system-ui,sans-serif;text-align:center}
main{max-width:22rem;padding:1.5rem}
h1{font-size:1.375rem;margin:1rem 0 .5rem}
p{color:#5b6b82;line-height:1.5}
button{margin-top:1rem;min-height:3rem;padding:0 1.75rem;border:0;border-radius:999px;background:#14325c;color:#fff;font:600 1rem system-ui,sans-serif;cursor:pointer}
</style>
</head>
<body>
<main>
<img src="/icons/icon-192.png" alt="" width="96" height="96">
<h1>${t.pwa.offlineTitle}</h1>
<p>${t.pwa.offlineText}</p>
<button type="button" onclick="location.reload()">${t.failure.retry}</button>
</main>
<script>addEventListener("online", () => location.reload())</script>
</body>
</html>`;

export const GET = () => new Response(page, { headers: { "Content-Type": "text/html; charset=utf-8" } });
