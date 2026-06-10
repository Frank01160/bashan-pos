// Cart Management
class CartManager {
  constructor() {
    this.cart = [];
    this.discount = 0;
    this.loadCart();
  }

  addItem(product, quantity) {
    // Check if product already in cart
    const existingIndex = this.cart.findIndex(item => item.productId === product.id);
    
    if (existingIndex >= 0) {
      this.cart[existingIndex].quantity += quantity;
    } else {
      this.cart.push({
        productId: product.id,
        name: product.name,
        category: product.category,
        pricePerKg: product.sellingPricePerKg,
        quantity: quantity,
        kgPerBag: product.kgPerBag,
        maxAvailable: product.totalKgInStock
      });
    }
    
    this.saveCart();
    this.renderCart();
  }

  removeItem(index) {
    this.cart.splice(index, 1);
    this.saveCart();
    this.renderCart();
  }

  updateQuantity(index, newQuantity) {
    if (newQuantity <= 0) {
      this.removeItem(index);
    } else {
      this.cart[index].quantity = newQuantity;
    }
    this.saveCart();
    this.renderCart();
  }

  setDiscount(amount) {
    this.discount = parseFloat(amount) || 0;
    this.saveCart();
    this.renderCart();
  }

  getSubtotal() {
    return this.cart.reduce((sum, item) => {
      return sum + (item.pricePerKg * item.quantity);
    }, 0);
  }

  getTotal() {
    return this.getSubtotal() - this.discount;
  }

  clearCart() {
    this.cart = [];
    this.discount = 0;
    this.saveCart();
    this.renderCart();
  }

  isEmpty() {
    return this.cart.length === 0;
  }

  saveCart() {
    const cartData = {
      items: this.cart,
      discount: this.discount,
      timestamp: new Date().toISOString()
    };
    localStorage.setItem('bashan_active_cart', JSON.stringify(cartData));
  }

  loadCart() {
    const saved = localStorage.getItem('bashan_active_cart');
    if (saved) {
      const cartData = JSON.parse(saved);
      this.cart = cartData.items || [];
      this.discount = cartData.discount || 0;
    }
  }

  // Suspend current cart
  async suspendCart() {
    if (this.isEmpty()) return;
    
    try {
      await db.collection('suspendedCarts').add({
        items: this.cart,
        discount: this.discount,
        subtotal: this.getSubtotal(),
        total: this.getTotal(),
        cashierId: authSystem.currentUser?.uid,
        cashierName: authSystem.currentUser?.email,
        suspendedAt: firebase.firestore.FieldValue.serverTimestamp()
      });
      
      this.clearCart();
      Utils.showToast('Cart suspended successfully', 'success');
      return true;
    } catch (error) {
      console.error('Suspend cart error:', error);
      Utils.showToast('Failed to suspend cart', 'error');
      return false;
    }
  }

  // Load suspended carts
  async getSuspendedCarts() {
    try {
      const snapshot = await db.collection('suspendedCarts')
        .orderBy('suspendedAt', 'desc')
        .limit(10)
        .get();
      
      const carts = [];
      snapshot.forEach((doc) => {
        carts.push({ id: doc.id, ...doc.data() });
      });
      
      return carts;
    } catch (error) {
      console.error('Get suspended carts error:', error);
      return [];
    }
  }

  // Resume a suspended cart
  async resumeCart(cartId) {
    try {
      const cartDoc = await db.collection('suspendedCarts').doc(cartId).get();
      const cartData = cartDoc.data();
      
      this.cart = cartData.items;
      this.discount = cartData.discount;
      this.saveCart();
      this.renderCart();
      
      // Delete the suspended cart
      await db.collection('suspendedCarts').doc(cartId).delete();
      
      Utils.showToast('Cart resumed', 'success');
      return true;
    } catch (error) {
      console.error('Resume cart error:', error);
      return false;
    }
  }

  renderCart() {
    const cartContainer = document.getElementById('cartItems');
    const subtotalEl = document.getElementById('cartSubtotal');
    const discountEl = document.getElementById('cartDiscount');
    const totalEl = document.getElementById('cartTotal');
    
    if (!cartContainer) return;

    if (this.isEmpty()) {
      cartContainer.innerHTML = `
        <div class="empty-cart">
          <span style="font-size: 3rem;">🛒</span>
          <p>Cart is empty</p>
          <p class="text-muted">Add products to begin sale</p>
        </div>
      `;
    } else {
      cartContainer.innerHTML = this.cart.map((item, index) => `
        <div class="cart-item">
          <div class="cart-item-info">
            <div class="cart-item-name">${item.name}</div>
            <div class="cart-item-details">
              ${item.quantity}kg × ${Utils.formatCurrency(item.pricePerKg)}/kg
            </div>
          </div>
          <div class="cart-item-amount">
            ${Utils.formatCurrency(item.pricePerKg * item.quantity)}
          </div>
          <button class="cart-item-remove" onclick="cartManager.removeItem(${index})" title="Remove item">
            ✕
          </button>
        </div>
      `).join('');
    }

    if (subtotalEl) subtotalEl.textContent = Utils.formatCurrency(this.getSubtotal());
    if (discountEl) discountEl.value = this.discount;
    if (totalEl) totalEl.textContent = Utils.formatCurrency(this.getTotal());
  }
}

const cartManager = new CartManager();