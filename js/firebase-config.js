// Firebase Configuration
const firebaseConfig = {
  apiKey: "AIzaSyDxIP72M9krckfjOwj8rMfKcTyiAG9Tseo",
  authDomain: "bashan-pos.firebaseapp.com",
  projectId: "bashan-pos",
  storageBucket: "bashan-pos.firebasestorage.app",
  messagingSenderId: "846016217145",
  appId: "1:846016217145:web:9d0b4b1aafd3c840a98de8",
  measurementId: "G-BC4386ZQJZ"
};

// Initialize Firebase
firebase.initializeApp(firebaseConfig);
const db = firebase.firestore();
const auth = firebase.auth();

// Enable offline persistence
db.enablePersistence()
  .then(() => console.log("Offline mode ready"))
  .catch((err) => console.log("Offline error:", err));