// POS System Logic
class POSSystem {
  constructor() {
    this.products = [];
    this.categories = [];
    this.selectedCategory = 'all';
    this.searchQuery = '';
  }

  async loadProducts() {
    try {
      const snapshot = await db.collection('products')
        .where('isActive', '==', true)
        .orderBy('name')
        .get();
      
      this.products = [];
      this.categories = new Set();
      
      snapshot.forEach((doc) => {
        const product = { id: doc.id, ...doc.data() };
        this.products.push(product);
        this.categories.add(product.category);
      });
      
      this.renderProducts();
      this.renderCategoryFilter();
    } catch (error) {
      console.error('Load products error:', error);
      Utils.showToast('Failed to load products', 'error');
    }
  }

  filterProducts() {
    let filtered = this.products;
    
    if (this.selectedCategory !== 'all') {
      filtered = filtered.filter(p => p.category === this.selectedCategory);
    }
    
    if (this.searchQuery) {
      const query = this.searchQuery.toLowerCase();
      filtered = filtered.filter(p => p.name.toLowerCase().includes(query));
    }
    
    return filtered;
  }

  renderProducts() {
    const container = document.getElementById('productGrid');
    if (!container) return;
    
    const filtered = this.filterProducts();
    
    if (filtered.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <span style="font-size: 3rem;">📦</span>
          <p>No products found</p>
          <p class="text-muted">Try different category or search</p>
        </div>
      `;
      return;
    }
    
    container.innerHTML = filtered.map(product => {
      const stockDisplay = stockManager.calculateStockDisplay(
        product.totalKgInStock, 
        product.kgPerBag
      );
      
      const isLowStock = product.totalKgInStock <= product.lowStockThresholdKg;
      
      return `
        <div class="product-card ${isLowStock ? 'low-stock' : ''}">
          <div class="product-header">
            <span class="product-name">${product.name}</span>
            <span class="product-category">${product.category}</span>
          </div>
          <div class="product-stock ${isLowStock ? 'text-warning' : ''}">
            📦 ${stockDisplay.display}
          </div>
          <div class="product-price">
            ${Utils.formatCurrency(product.sellingPricePerKg)}/kg
          </div>
          <div class="product-actions">
            <input 
              type="number" 
              id="qty_${product.id}" 
              class="qty-input" 
              placeholder="kg" 
              min="1" 
              max="${product.totalKgInStock}"
              value="1"
            >
            <button 
              class="btn btn-primary btn-sm" 
              onclick="posSystem.addToCart('${product.id}')"
              ${product.totalKgInStock <= 0 ? 'disabled' : ''}
            >
              ADD
            </button>
          </div>
          ${isLowStock ? '<div class="low-stock-badge">⚠️ Low Stock</div>' : ''}
        </div>
      `;
    }).join('');
  }

  renderCategoryFilter() {
    const select = document.getElementById('categoryFilter');
    if (!select) return;
    
    select.innerHTML = `
      <option value="all">All Categories</option>
      ${[...this.categories].sort().map(cat => `
        <option value="${cat}">${cat}</option>
      `).join('')}
    `;
  }

  addToCart(productId) {
    const product = this.products.find(p => p.id === productId);
    if (!product) return;
    
    const qtyInput = document.getElementById(`qty_${productId}`);
    const quantity = parseFloat(qtyInput?.value) || 1;
    
    if (quantity > product.totalKgInStock) {
      Utils.showToast(`Only ${product.totalKgInStock}kg available`, 'warning');
      return;
    }
    
    if (quantity <= 0) {
      Utils.showToast('Please enter a valid quantity', 'warning');
      return;
    }
    
    cartManager.addItem(product, quantity);
    Utils.showToast(`${quantity}kg ${product.name} added to cart`, 'success');
    qtyInput.value = 1;
  }

  async completeCashSale(amountReceived) {
    const total = cartManager.getTotal();
    
    if (amountReceived < total) {
      Utils.showToast('Amount received is less than total', 'error');
      return false;
    }
    
    const change = amountReceived - total;
    
    try {
      await this.processSale('cash', { amountReceived, change });
      return { success: true, change };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  async completeMpesaSale(mpesaCode) {
    if (!mpesaCode || mpesaCode.trim() === '') {
      Utils.showToast('Please enter M-Pesa confirmation code', 'warning');
      return false;
    }
    
    try {
      await this.processSale('mpesa', { mpesaCode });
      return { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  async processSale(paymentMethod, paymentDetails) {
    const receiptNumber = Utils.generateReceiptNumber();
    const subtotal = cartManager.getSubtotal();
    const discount = cartManager.discount;
    const total = cartManager.getTotal();
    
    const transaction = {
      receiptNumber: receiptNumber,
      items: cartManager.cart,
      subtotal: subtotal,
      discountAmount: discount,
      total: total,
      paymentMethod: paymentMethod,
      paymentDetails: paymentDetails,
      cashierId: authSystem.currentUser?.uid || 'unknown',
      cashierName: authSystem.currentUser?.email || 'unknown',
      status: 'completed',
      createdAt: firebase.firestore.FieldValue.serverTimestamp()
    };
    
    // Save transaction and deduct stock
    const batch = db.batch();
    
    // Add transaction
    const transactionRef = db.collection('transactions').doc();
    batch.set(transactionRef, transaction);
    
    // Deduct stock for each item
    for (const item of cartManager.cart) {
      const productRef = db.collection('products').doc(item.productId);
      const product = this.products.find(p => p.id === item.productId);
      
      if (product) {
        const newTotalKg = product.totalKgInStock - item.quantity;
        const stockDisplay = stockManager.calculateStockDisplay(newTotalKg, product.kgPerBag);
        
        batch.update(productRef, {
          totalKgInStock: newTotalKg,
          baseUnitsInStock: stockDisplay.fullBags,
          looseKgRemaining: stockDisplay.looseKg,
          updatedAt: firebase.firestore.FieldValue.serverTimestamp()
        });
        
        // Log stock movement
        const movementRef = db.collection('stockMovements').doc();
        batch.set(movementRef, {
          productId: item.productId,
          productName: item.name,
          type: 'SALE',
          quantityKg: -item.quantity,
          receiptNumber: receiptNumber,
          previousTotalKg: product.totalKgInStock,
          newTotalKg: newTotalKg,
          performedBy: authSystem.currentUser?.uid || 'unknown',
          performedByName: authSystem.currentUser?.email || 'unknown',
          timestamp: firebase.firestore.FieldValue.serverTimestamp()
        });
      }
    }
    
    await batch.commit();
    
    // Show receipt
    this.showReceipt(transaction);
    
    // Check for low stock
    this.checkLowStockAlerts();
    
    // Clear cart
    cartManager.clearCart();
    
    Utils.showToast('Sale completed successfully!', 'success');
    return receiptNumber;
  }

  showReceipt(transaction) {
    const receiptWindow = window.open('', 'Receipt', 'width=400,height=600');
    receiptWindow.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Receipt - ${transaction.receiptNumber}</title>
        <style>
          body { font-family: 'Courier New', monospace; padding: 20px; max-width: 350px; margin: auto; }
          .header { text-align: center; border-bottom: 1px dashed #000; padding-bottom: 10px; }
          .items { margin: 15px 0; }
          .item { display: flex; justify-content: space-between; margin: 5px 0; }
          .total { border-top: 1px dashed #000; padding-top: 10px; font-weight: bold; font-size: 1.2em; }
          .footer { text-align: center; margin-top: 20px; font-size: 0.9em; }
          @media print { body { padding: 0; } button { display: none; } }
        </style>
      </head>
      <body>
        <div class="header">
          <h2>🌿 BASHAN ANIMAL FEEDS</h2>
          <p>Quality Feeds Since 2015</p>
          <p>Receipt: ${transaction.receiptNumber}</p>
          <p>Date: ${new Date().toLocaleString()}</p>
          <p>Cashier: ${transaction.cashierName}</p>
        </div>
        <div class="items">
          ${transaction.items.map(item => `
            <div class="item">
              <span>${item.name} (${item.quantity}kg)</span>
              <span>${Utils.formatCurrency(item.pricePerKg * item.quantity)}</span>
            </div>
          `).join('')}
        </div>
        <p>Subtotal: ${Utils.formatCurrency(transaction.subtotal)}</p>
        ${transaction.discountAmount > 0 ? `<p>Discount: -${Utils.formatCurrency(transaction.discountAmount)}</p>` : ''}
        <div class="total">
          <p>TOTAL: ${Utils.formatCurrency(transaction.total)}</p>
        </div>
        <p>Payment: ${transaction.paymentMethod.toUpperCase()}</p>
        ${transaction.paymentDetails.change ? `<p>Change: ${Utils.formatCurrency(transaction.paymentDetails.change)}</p>` : ''}
        ${transaction.paymentDetails.mpesaCode ? `<p>M-Pesa: ${transaction.paymentDetails.mpesaCode}</p>` : ''}
        <div class="footer">
          <p>Thank you for your purchase!</p>
          <p>Bashan Animal Feeds</p>
        </div>
        <button onclick="window.print()" style="display:block;margin:20px auto;padding:10px 20px;">🖨️ Print Receipt</button>
      </body>
      </html>
    `);
    receiptWindow.document.close();
  }

  async checkLowStockAlerts() {
    const lowStockProducts = await stockManager.checkLowStock();
    
    for (const product of lowStockProducts) {
      Utils.showToast(
        `⚠️ Low Stock: ${product.name} — ${product.stockDisplay}`,
        'warning'
      );
    }
  }
}

const posSystem = new POSSystem();