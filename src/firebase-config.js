import { initializeApp } from "firebase/app";
import { getAuth, initializeAuth, indexedDBLocalPersistence, connectAuthEmulator } from "firebase/auth";
import { Capacitor } from "@capacitor/core";
import { getFirestore, initializeFirestore, persistentLocalCache, persistentSingleTabManager, connectFirestoreEmulator } from "firebase/firestore";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID
};

const app = initializeApp(firebaseConfig);
// Diz se a página está no app do celular ou no navegador
const noApp = Capacitor.isNativePlatform();
// No app do celular, getAuth esperaria por um script do Google ao abrir, o que atrasa o início sem internet
const auth = noApp
  ? initializeAuth(app, { persistence: indexedDBLocalPersistence })
  : getAuth(app);
// Só o app guarda os dados no aparelho: o site pode ser aberto em um computador compartilhado.
// forceOwnership: ao trocar de página, a nova assume os dados sem esperar a anterior
const db = noApp
  ? initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentSingleTabManager({ forceOwnership: true }) }) })
  : getFirestore(app);

if (location.hostname === "localhost") {
  // Conectar Auth (padrão porta 9099)
  connectAuthEmulator(auth, "http://127.0.0.1:9099");

  // Conectar Firestore (padrão porta 8080)
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
}

export { auth }; // Exportando auth e funções necessárias
export { db }; // Exportando db para uso em outros módulos
export { noApp };
