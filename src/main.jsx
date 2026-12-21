import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import ErrorBoundary from './components/ErrorBoundary.jsx'
import { installerLiensExternes, installerRetour, quitterApp } from './lib/natif.js'

// Erreurs hors rendu (gestionnaires d'événements, promesses, code asynchrone) :
// le garde-fou React ne les voit pas, et sur Chrome mobile il n'y a pas de
// console pour les lire. Un bandeau les affiche donc à l'écran.
// Ses couleurs sont écrites en dur exprès (exception à la règle des jetons) : il doit rester lisible même quand la
// panne empêche la feuille de style de se charger. Blanc sur #b91c1c : 6,47:1.
function bandeauErreur(texte) {
  // L'alerte est annoncée par le lecteur d'écran, et le bouton qu'elle contient se masque aussi au clavier.
  const alerte = document.createElement("div")
  alerte.setAttribute("role", "alert")
  alerte.style.cssText = "position:fixed; top:0; left:0; right:0; z-index:99999"
  const bouton = document.createElement("button")
  bouton.type = "button"
  bouton.style.cssText =
    "display:block; width:100%; min-height:48px; border:0; text-align:left; background:#b91c1c;" +
    "color:#fff; padding:calc(10px + env(safe-area-inset-top,0px)) 12px 10px;" +
    "font:.75rem/1.4 ui-monospace,monospace; white-space:pre-wrap; overflow-wrap:anywhere; cursor:pointer"
  bouton.textContent = texte + "\n(toucher pour masquer)"
  bouton.onclick = () => alerte.remove()
  alerte.appendChild(bouton)
  document.body.appendChild(alerte)
}

window.addEventListener("error", e => {
  bandeauErreur(`ERREUR : ${e.message}\n${e.filename || ""}:${e.lineno || "?"}`)
})
window.addEventListener("unhandledrejection", e => {
  bandeauErreur(`PROMESSE REJETÉE : ${e.reason?.message || e.reason}`)
})

// Dans l'application Android, un lien externe se chargerait DANS la WebView,
// qui devient alors un navigateur sans barre d'adresse dont on ne ressort pas.
// Posé ici, avant le premier rendu, l'écouteur couvre tous les liens de
// l'application — y compris ceux qu'on ajoutera plus tard. Sur le web, la
// fonction ne fait rien.
installerLiensExternes()

// Le bouton Retour, au même endroit et pour la même raison : un seul écouteur,
// posé avant le premier rendu, qui couvre toute l'application. Il referme ce
// qui est au premier plan, et quitte quand il n'y a rien à refermer — sans
// quoi, Capacitor ne faisant rien faute d'historique à remonter, le bouton
// reste mort et on ne peut plus sortir de l'application.
//
// Ici plutôt que dans un effet de React : StrictMode monte les effets deux fois
// en développement, et deux écouteurs quitteraient l'application au premier
// appui sur Retour, panneau ouvert ou non.
installerRetour(quitterApp)

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
)
