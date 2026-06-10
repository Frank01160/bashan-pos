// Utility Functions
class Utils {
  static formatCurrency(amount) {
    return 'Ksh ' + Number(amount).toLocaleString('en-KE', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 0
    });
  }

  static formatDate(timestamp) {
    if (!timestamp) return '';
    const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
    return date.toLocaleDateString('en-KE', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  }

  static formatTime(timestamp) {
    if (!timestamp) return '';
    const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
    return date.toLocaleTimeString('en-KE', {
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  static formatDateTime(timestamp) {
    return Utils.formatDate(timestamp) + ' ' + Utils.formatTime(timestamp);
  }

  static generateReceiptNumber() {
    const date = new Date();
    const year = date.getFullYear();
    const random = Math.floor(1000 + Math.random() * 9000);
    return `BASH-${year}-${random}`;
  }

  static showToast(message, type = 'info') {
    const container = document.getElementById('toastContainer');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.innerHTML = `
      <span class="toast-icon">${type === 'warning' ? '⚠️' : type === 'success' ? '✅' : 'ℹ️'}</span>
      <span class="toast-message">${message}</span>
    `;
    
    container.appendChild(toast);
    
    setTimeout(() => {
      toast.style.animation = 'slideOut 0.3s ease forwards';
      setTimeout(() => toast.remove(), 300);
    }, 5000);
  }

  static showModal(modalId) {
    document.getElementById(modalId).style.display = 'flex';
  }

  static hideModal(modalId) {
    document.getElementById(modalId).style.display = 'none';
  }

  static async confirmDialog(message) {
    return new Promise((resolve) => {
      const result = confirm(message);
      resolve(result);
    });
  }
}