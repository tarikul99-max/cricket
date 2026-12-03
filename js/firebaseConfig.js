// Firebase Configuration & Initialization
const firebaseConfig = {
  apiKey: "AIzaSyDgMdQnck6n4zCKgy7MOwsiW4_6CbgYoL0",
  authDomain: "playingsite-8bd07.firebaseapp.com",
  databaseURL: "https://playingsite-8bd07-default-rtdb.firebaseio.com",
  projectId: "playingsite-8bd07",
  storageBucket: "playingsite-8bd07.firebasestorage.app",
  messagingSenderId: "765554474404",
  appId: "1:765554474404:web:94c496cb2d5bdf138dd531",
  measurementId: "G-DYMKZBSFQ8"
};

firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const db = firebase.database();

// Keep user signed in across reloads and browser restarts until Sign Out
auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL).catch(() => {});

window.FirebaseServices = {
  auth,
  db,
  googleProvider: new firebase.auth.GoogleAuthProvider(),
  facebookProvider: new firebase.auth.FacebookAuthProvider()
};
