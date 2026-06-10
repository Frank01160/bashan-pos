// Authentication System
const AUTH_KEY = 'bashan_auth_session';

class AuthSystem {
  constructor() {
    this.currentUser = null;
    this.loadSession();
  }

  // Simple password protection using Firebase Auth
  async login(email, password) {
    try {
      const userCredential = await auth.signInWithEmailAndPassword(email, password);
      this.currentUser = userCredential.user;
      
      // Get user role from Firestore
      const userDoc = await db.collection('users').doc(userCredential.user.uid).get();
      const userData = userDoc.data();
      
      this.currentUser.role = userData.role;
      this.saveSession();
      
      return { success: true, role: userData.role };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  async register(email, password, name, role) {
    try {
      const userCredential = await auth.createUserWithEmailAndPassword(email, password);
      
      // Save user data to Firestore
      await db.collection('users').doc(userCredential.user.uid).set({
        name: name,
        email: email,
        role: role,
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      });
      
      return { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  async logout() {
    await auth.signOut();
    this.currentUser = null;
    localStorage.removeItem(AUTH_KEY);
    window.location.href = 'index.html';
  }

  saveSession() {
    localStorage.setItem(AUTH_KEY, JSON.stringify({
      uid: this.currentUser.uid,
      email: this.currentUser.email,
      role: this.currentUser.role
    }));
  }

  loadSession() {
    const session = localStorage.getItem(AUTH_KEY);
    if (session) {
      this.currentUser = JSON.parse(session);
    }
  }

  isAuthenticated() {
    return this.currentUser !== null;
  }

  checkAccess(allowedRoles) {
    if (!this.isAuthenticated()) {
      window.location.href = 'index.html';
      return false;
    }
    if (!allowedRoles.includes(this.currentUser.role)) {
      alert('Access denied. You don\'t have permission for this page.');
      window.location.href = 'index.html';
      return false;
    }
    return true;
  }
}

const authSystem = new AuthSystem();