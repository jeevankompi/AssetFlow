import { initializeApp } from 'firebase/app';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from 'firebase/firestore';
import { getAnalytics, isSupported } from 'firebase/analytics';

const env = import.meta.env || {};

const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: env.VITE_FIREBASE_APP_ID,
  measurementId: env.VITE_FIREBASE_MEASUREMENT_ID
};

export const isFirebaseConfigured = !!firebaseConfig.projectId;

let app;
let db;
let analytics;

if (isFirebaseConfigured) {
  try {
    app = initializeApp(firebaseConfig);

    // Initialize Firestore with persistent offline caching
    db = initializeFirestore(app, {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager()
      })
    });

    // Safely check and initialize Analytics
    isSupported().then(supported => {
      if (supported && firebaseConfig.measurementId) {
        analytics = getAnalytics(app);
        console.log('Firebase Analytics initialized successfully.');
      }
    }).catch(err => {
      console.warn('Firebase Analytics is not supported in this environment:', err);
    });

    console.log('Firebase Firestore initialized with persistent cache.');
  } catch (error) {
    console.error('Error initializing Firebase:', error);
  }
} else {
  console.warn('Firebase configuration is missing in .env. Running in Local Storage simulation mode.');
}

export { db, analytics };


