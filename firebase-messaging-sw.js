/* Courinvest Hub — service worker só para os avisos push (Firebase Cloud Messaging), v566.
   Tem que ser um arquivo de verdade ao lado do index.html: o service worker do app é montado
   em memória e o FCM precisa de um script com endereço próprio para receber push com o app fechado.
   Registrado pelo Hub com escopo "firebase-cloud-messaging-push-scope", não mexe no cache do app. */
importScripts("https://www.gstatic.com/firebasejs/10.13.2/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/10.13.2/firebase-messaging-compat.js");

firebase.initializeApp({
  apiKey: "AIzaSyC4RLs-5QY3Kzf6Lauqbmj3Qj3C1RnuGtA",
  authDomain: "dashboard-courinvest.firebaseapp.com",
  projectId: "dashboard-courinvest",
  storageBucket: "dashboard-courinvest.firebasestorage.app",
  messagingSenderId: "688544704461",
  appId: "1:688544704461:web:9e15d2b8ed4040a7830684"
});

var HUB = self.location.href.replace(/firebase-messaging-sw\.js.*$/, "");
var LINK_PADRAO = HUB + "?pg=vencimentos";
var messaging = firebase.messaging();

/* Mensagens com "notification" o próprio SDK mostra. Esta parte cobre as que chegam só com dados. */
messaging.onBackgroundMessage(function (payload) {
  if (payload && payload.notification) return;
  var d = (payload && payload.data) || {};
  return self.registration.showNotification(d.titulo || "Courinvest Hub", {
    body: d.corpo || "", icon: HUB + "icon-192.png?v=557", badge: HUB + "icon-192.png?v=557",
    tag: d.tag || "courinvest", data: { link: d.link || LINK_PADRAO }
  });
});

/* Toque no aviso: abre (ou traz para a frente) o Hub na aba Vencimentos. */
self.addEventListener("notificationclick", function (event) {
  var n = event.notification;
  var dados = (n && n.data) || {};
  var link = dados.link || (dados.FCM_MSG && dados.FCM_MSG.data && dados.FCM_MSG.data.link) || LINK_PADRAO;
  n.close();
  event.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (lista) {
    for (var i = 0; i < lista.length; i++) {
      var c = lista[i];
      if (c.url.indexOf(HUB) === 0 && "focus" in c) { try { c.navigate(link); } catch (e) {} return c.focus(); }
    }
    return self.clients.openWindow ? self.clients.openWindow(link) : null;
  }));
});

self.addEventListener("install", function () { self.skipWaiting(); });
self.addEventListener("activate", function (e) { e.waitUntil(self.clients.claim()); });
