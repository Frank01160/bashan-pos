// Stock Management Logic
class StockManager {
  constructor() {
    this.db = db;
  }

  // Calculate stock display from kg
  calculateStockDisplay(totalKg, kgPerBag) {
    const fullBags = Math.floor(totalKg / kgPerBag);
    const looseKg = totalKg % kgPerBag;
    return {
      fullBags: fullBags,
      looseKg: looseKg,
      totalKg: totalKg,
      display: looseKg > 0 
        ? `${fullBags} Bags + ${looseKg}kg (${totalKg}kg total)`
        : `${fullBags} Bags (${totalKg}kg)`
    };
  }

  // Deduct stock after sale
  async deductStock(productId, kgSold) {
    try {
      const productRef = this.db.collection('products').doc(productId);
      
      await this.db.runTransaction(async (transaction) => {
        const productDoc = await transaction.get(productRef);
        if (!productDoc.exists) throw new Error('Product not found');
        
        const product = productDoc.data();
        const newTotalKg = product.totalKgInStock - kgSold;
        
        if (newTotalKg < 0) {
          throw new Error(`Insufficient stock for ${product.name}`);
        }
        
        const stockDisplay = this.calculateStockDisplay(newTotalKg, product.kgPerBag);
        
        transaction.update(productRef, {
          totalKgInStock: newTotalKg,
          baseUnitsInStock: stockDisplay.fullBags,
          looseKgRemaining: stockDisplay.looseKg,
          updatedAt: firebase.firestore.FieldValue.serverTimestamp()
        });
        
        // Log stock movement
        const movementRef = this.db.collection('stockMovements').doc();
        transaction.set(movementRef, {
          productId: productId,
          productName: product.name,
          type: 'SALE',
          quantityKg: -kgSold,
          previousTotalKg: product.totalKgInStock,
          newTotalKg: newTotalKg,
          performedBy: authSystem.currentUser?.uid || 'unknown',
          performedByName: authSystem.currentUser?.email || 'unknown',
          timestamp: firebase.firestore.FieldValue.serverTimestamp()
        });
        
        return { newTotalKg, stockDisplay };
      });
      
      return { success: true };
    } catch (error) {
      console.error('Stock deduction error:', error);
      return { success: false, error: error.message };
    }
  }

  // Add stock (manager function)
  async addStock(productId, bagsToAdd, costPerBag) {
    try {
      const productRef = this.db.collection('products').doc(productId);
      
      await this.db.runTransaction(async (transaction) => {
        const productDoc = await transaction.get(productRef);
        if (!productDoc.exists) throw new Error('Product not found');
        
        const product = productDoc.data();
        const kgToAdd = bagsToAdd * product.kgPerBag;
        const newTotalKg = product.totalKgInStock + kgToAdd;
        const stockDisplay = this.calculateStockDisplay(newTotalKg, product.kgPerBag);
        
        transaction.update(productRef, {
          totalKgInStock: newTotalKg,
          baseUnitsInStock: stockDisplay.fullBags,
          looseKgRemaining: stockDisplay.looseKg,
          costPricePerKg: costPerBag / product.kgPerBag,
          updatedAt: firebase.firestore.FieldValue.serverTimestamp()
        });
        
        // Log stock movement
        const movementRef = this.db.collection('stockMovements').doc();
        transaction.set(movementRef, {
          productId: productId,
          productName: product.name,
          type: 'ADD',
          quantityKg: kgToAdd,
          bagsAdded: bagsToAdd,
          costPerBag: costPerBag,
          previousTotalKg: product.totalKgInStock,
          newTotalKg: newTotalKg,
          performedBy: authSystem.currentUser?.uid || 'unknown',
          performedByName: authSystem.currentUser?.email || 'unknown',
          timestamp: firebase.firestore.FieldValue.serverTimestamp()
        });
        
        return { newTotalKg, stockDisplay };
      });
      
      return { success: true };
    } catch (error) {
      console.error('Add stock error:', error);
      return { success: false, error: error.message };
    }
  }

  // Check low stock
  async checkLowStock() {
    try {
      const snapshot = await this.db.collection('products')
        .where('isActive', '==', true)
        .get();
      
      const lowStockProducts = [];
      
      snapshot.forEach((doc) => {
        const product = { id: doc.id, ...doc.data() };
        if (product.totalKgInStock <= product.lowStockThresholdKg) {
          const display = this.calculateStockDisplay(product.totalKgInStock, product.kgPerBag);
          lowStockProducts.push({
            ...product,
            stockDisplay: display.display
          });
        }
      });
      
      return lowStockProducts;
    } catch (error) {
      console.error('Check low stock error:', error);
      return [];
    }
  }
}

const stockManager = new StockManager();