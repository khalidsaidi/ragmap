// Sign-in for the account and connect pages: Firebase Authentication with Google, loaded only on those
// two pages. window.RagmapAuth.ready resolves once it is known whether someone is signed in.
(function () {
  var SDK = 'https://www.gstatic.com/firebasejs/12.13.0/';
  function load(file) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = SDK + file;
      s.onload = resolve;
      s.onerror = function () { reject(new Error('Could not load sign-in. Check your connection and try again.')); };
      document.head.appendChild(s);
    });
  }
  var auth;
  var ready = fetch('/api/connect?config').then(function (r) {
    if (r.status === 404) throw new Error('Accounts are not available yet.');
    if (!r.ok) throw new Error('RAGMap could not be reached. Try again.');
    return r.json();
  }).then(function (config) {
    return load('firebase-app-compat.js').then(function () { return load('firebase-auth-compat.js'); }).then(function () {
      firebase.initializeApp(config.firebase);
      auth = firebase.auth();
      return new Promise(function (resolve) {
        var stop = auth.onAuthStateChanged(function (user) { stop(); resolve(user); });
      });
    });
  });
  window.RagmapAuth = {
    ready: ready,
    user: function () { return auth && auth.currentUser; },
    // Leaves for Google and comes back to this same page, signed in. The sign-in handler is served on
    // this site's own domain (vercel.json), so this works where pop-ups and third-party storage don't.
    signIn: function () { return auth.signInWithRedirect(new firebase.auth.GoogleAuthProvider()).then(function () { return new Promise(function () {}); }); },
    signOut: function () { return auth.signOut(); },
    idToken: function () { return auth.currentUser ? auth.currentUser.getIdToken(true) : Promise.resolve(null); }
  };
})();
