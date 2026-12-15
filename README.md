# Khalid Baker – Portfolio

Persoonlijke portfolio van Khalid Baker: software development student aan het ROC Mondriaan en stagiair bij Competa IT.

- Live (GitHub Pages): https://khalidbaker1.github.io/
- Live (Vercel, met CMS): het adres dat Vercel je geeft, bijv. `https://khalidbaker.vercel.app`

## Wat zit waar?

| Pad | Wat |
| --- | --- |
| `index.html` | De portfolio (NL/EN). De secties worden gevuld vanuit `data/content.js` |
| `data/content.js` | **Alle inhoud**: teksten, ervaring, skills, projecten, contact. Wordt bijgewerkt door het CMS |
| `admin.html` | Het CMS (alleen op Vercel, met wachtwoord) |
| `api/` | Serverfuncties voor het CMS (Vercel): inloggen, uitloggen, inhoud lezen en publiceren |
| `cv.html`, `docs/Khalid-Baker-CV.pdf` | Je CV als webpagina en als PDF |
| `css/`, `js/` | Styling en scripts. `main.js` = portfolio, `admin.js` = CMS, de rest = de games |
| `projects/` | De browsergames (Vier op een rij, Hoger/Lager, Tic Tac Toe, Whack-a-Mole) |
| `img/` | Foto, iconen (`img/icons/`) en projectafbeeldingen (`img/projects/`) |
| `vercel.json` | Vercel-instellingen: het adres `/admin` en beveiligingsheaders |

## Lokaal bekijken

Het is gewone HTML/CSS/JS, er hoeft niets gebouwd te worden.

- **VS Code:** installeer de extensie **Live Server** en klik op **Go Live**.
- **Terminal:** `npx serve .` en open `http://localhost:3000`.

Het CMS werkt lokaal alleen met de Vercel CLI, omdat het de serverfuncties in `api/` nodig heeft:

```bash
npm install -g vercel
vercel login
vercel link          # koppel de map aan je Vercel-project
vercel env pull      # haalt CMS_PASSWORD en GITHUB_TOKEN op
vercel dev           # open daarna http://localhost:3000/admin
```

Let op: ook lokaal publiceert het CMS echt naar GitHub.

## Vercel instellen (eenmalig)

1. Ga naar [vercel.com](https://vercel.com), log in met GitHub en kies **Add New… → Project**.
2. Importeer de repository **KhalidBaker1.github.io**. Framework: **Other**. Build- en output-instellingen leeg laten.
3. Maak een GitHub-token voor het CMS: GitHub → **Settings → Developer settings → Fine-grained tokens → Generate new token**
   - Repository access: **Only select repositories** → `KhalidBaker1.github.io`
   - Permissions → **Contents: Read and write**
4. Zet in Vercel bij **Settings → Environment Variables**:
   - `CMS_PASSWORD`: een sterk wachtwoord (lang, uniek) waarmee je op `/admin` inlogt
   - `GITHUB_TOKEN`: het token uit stap 3
5. Klik op **Redeploy**. Klaar: open `https://<jouw-project>.vercel.app/admin`.

Vercel zet de site daarna automatisch opnieuw online bij elke wijziging in `main`, ook als die van het CMS komt.

## Het CMS gebruiken

1. Ga naar `/admin` op je Vercel-adres en log in met je wachtwoord.
2. Pas aan wat je wilt in de tabbladen **Profiel**, **Ervaring**, **Skills** en **Projecten** (Nederlands én Engels).
3. Klik op **Voorbeeld** om je wijzigingen te zien voordat ze live gaan.
4. Klik op **Publiceren** (of `Ctrl`/`Cmd` + `S`). Het CMS maakt dan één commit op GitHub met je nieuwe `data/content.js` en eventuele nieuwe afbeeldingen. Na een minuut of twee staat het live, op Vercel én op GitHub Pages.

**Een skill met een nieuw icoon?** Kies een icoon uit de lijst bij het veld *Icoon*. Staat het er niet tussen, klik dan op **Upload** en kies een SVG of PNG (bijvoorbeeld van [devicon.dev](https://devicon.dev) of [simpleicons.org](https://simpleicons.org)). Het icoon wordt samen met de rest gepubliceerd. Typ je een pad naar een icoon dat niet bestaat, dan zie je een rode waarschuwing; op de site verschijnt dan de eerste letter van de skill.

**Waarom is dit veilig?** Het wachtwoord en het GitHub-token staan alleen op de server van Vercel, nooit in de browser of in de code. Na het inloggen krijg je een ondertekende cookie die JavaScript niet kan lezen. Verzoeken van andere websites worden geweigerd. De pagina `/admin` zelf is wel te openen, maar zonder je wachtwoord kan niemand iets zien of veranderen. Zoekmachines slaan hem over.

## Iets met de hand aanpassen

- **Inhoud:** `data/content.js` (geldige JSON houden tussen de accolades).
- **Vaste teksten en de Engelse vertaling daarvan:** `index.html` en het blok `EN` in `js/main.js`.
- **CV:** pas `cv.html` aan en maak een nieuwe PDF: open `cv.html` in Chrome → **Printen** → *Opslaan als PDF* (A4, marges *Geen*, *Achtergrondafbeeldingen* aan) → sla op als `docs/Khalid-Baker-CV.pdf`.

## Code-stijl

Opmaak volgens [Prettier](https://prettier.io) (`.prettierrc.json`) en `.editorconfig`:

```bash
npx prettier --write "js/**/*.js" "css/**/*.css" "api/**/*.js"
```

`data/content.js` wordt bewust overgeslagen: het CMS schrijft dat bestand als JSON.
