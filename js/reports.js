// Reports System
class ReportSystem {
    constructor() {
        this.db = db;
    }

    async generateDailyReport(date) {
        const startOfDay = new Date(date);
        startOfDay.setHours(0, 0, 0, 0);
        
        const endOfDay = new Date(date);
        endOfDay.setHours(23, 59, 59, 999);
        
        return this.generateReport(startOfDay, endOfDay);
    }

    async generateReport(startDate, endDate) {
        try {
            const start = startDate instanceof Date ? startDate : new Date(startDate);
            const end = endDate instanceof Date ? endDate : new Date(endDate);
            
            if (endDate instanceof Date === false) {
                end.setHours(23, 59, 59, 999);
            }
            
            const snapshot = await this.db.collection('transactions')
                .where('status', '==', 'completed')
                .where('createdAt', '>=', start)
                .where('createdAt', '<=', end)
                .orderBy('createdAt', 'desc')
                .get();
            
            const report = {
                transactions: [],
                totalRevenue: 0,
                totalDiscounts: 0,
                cashTotal: 0,
                cashCount: 0,
                mpesaTotal: 0,
                mpesaCount: 0,
                totalTransactions: 0,
                discountCount: 0
            };
            
            snapshot.forEach((doc) => {
                const t = doc.data();
                report.transactions.push({ id: doc.id, ...t });
                report.totalRevenue += t.total || 0;
                report.totalDiscounts += t.discountAmount || 0;
                
                if (t.discountAmount > 0) report.discountCount++;
                
                if (t.paymentMethod === 'cash') {
                    report.cashTotal += t.total || 0;
                    report.cashCount++;
                } else if (t.paymentMethod === 'mpesa') {
                    report.mpesaTotal += t.total || 0;
                    report.mpesaCount++;
                }
                
                report.totalTransactions++;
            });
            
            return report;
        } catch (error) {
            console.error('Generate report error:', error);
            return {
                transactions: [],
                totalRevenue: 0,
                totalDiscounts: 0,
                cashTotal: 0,
                cashCount: 0,
                mpesaTotal: 0,
                mpesaCount: 0,
                totalTransactions: 0,
                discountCount: 0
            };
        }
    }

    async getSalesHistory(startDate, endDate, filters = {}) {
        try {
            let query = this.db.collection('transactions')
                .where('status', '==', 'completed');
            
            if (startDate) {
                query = query.where('createdAt', '>=', new Date(startDate));
            }
            if (endDate) {
                query = query.where('createdAt', '<=', new Date(endDate));
            }
            
            query = query.orderBy('createdAt', 'desc').limit(100);
            
            const snapshot = await query.get();
            const transactions = [];
            
            snapshot.forEach((doc) => {
                const t = doc.data();
                
                // Apply filters
                if (filters.paymentMethod && filters.paymentMethod !== 'all') {
                    if (t.paymentMethod !== filters.paymentMethod) return;
                }
                if (filters.search) {
                    const search = filters.search.toLowerCase();
                    const matchesReceipt = t.receiptNumber?.toLowerCase().includes(search);
                    const matchesItem = t.items?.some(i => i.name.toLowerCase().includes(search));
                    if (!matchesReceipt && !matchesItem) return;
                }
                
                transactions.push({ id: doc.id, ...t });
            });
            
            return transactions;
        } catch (error) {
            console.error('Get sales history error:', error);
            return [];
        }
    }

    async getStockMovements(productId = null, type = null) {
        try {
            let query = this.db.collection('stockMovements')
                .orderBy('timestamp', 'desc')
                .limit(100);
            
            if (productId) {
                query = query.where('productId', '==', productId);
            }
            if (type) {
                query = query.where('type', '==', type);
            }
            
            const snapshot = await query.get();
            const movements = [];
            
            snapshot.forEach((doc) => {
                movements.push({ id: doc.id, ...doc.data() });
            });
            
            return movements;
        } catch (error) {
            console.error('Get stock movements error:', error);
            return [];
        }
    }

    downloadPDF(reportData, dateLabel) {
        // Create printable HTML for PDF
        const printWindow = window.open('', '_blank', 'width=800,height=600');
        
        printWindow.document.write(`
            <!DOCTYPE html>
            <html>
            <head>
                <title>Sales Report - Bashan Animal Feeds</title>
                <style>
                    body { font-family: Arial, sans-serif; padding: 30px; }
                    .header { text-align: center; border-bottom: 3px solid #4CAF50; padding-bottom: 15px; margin-bottom: 20px; }
                    .header h1 { color: #2E7D32; margin: 0; }
                    .summary { display: grid; grid-template-columns: repeat(2, 1fr); gap: 15px; margin: 20px 0; }
                    .summary-card { border: 1px solid #ddd; padding: 15px; border-radius: 8px; }
                    table { width: 100%; border-collapse: collapse; margin: 15px 0; }
                    th { background: #4CAF50; color: white; padding: 10px; text-align: left; }
                    td { padding: 8px 10px; border-bottom: 1px solid #eee; }
                    .total-row { font-weight: bold; background: #E8F5E9; }
                    .footer { text-align: center; margin-top: 30px; color: #666; font-size: 0.9em; }
                    @media print { button { display: none; } }
                </style>
            </head>
            <body>
                <div class="header">
                    <h1>🌿 BASHAN ANIMAL FEEDS</h1>
                    <p>Sales Report — ${dateLabel}</p>
                    <p>Generated: ${new Date().toLocaleString()}</p>
                </div>
                
                <div class="summary">
                    <div class="summary-card">
                        <strong>Total Revenue:</strong> ${Utils.formatCurrency(reportData.totalRevenue)}
                    </div>
                    <div class="summary-card">
                        <strong>Total Transactions:</strong> ${reportData.totalTransactions}
                    </div>
                    <div class="summary-card">
                        <strong>Cash Sales:</strong> ${Utils.formatCurrency(reportData.cashTotal)} (${reportData.cashCount} txns)
                    </div>
                    <div class="summary-card">
                        <strong>M-Pesa Sales:</strong> ${Utils.formatCurrency(reportData.mpesaTotal)} (${reportData.mpesaCount} txns)
                    </div>
                </div>
                
                <h3>Sales Transactions</h3>
                <table>
                    <thead>
                        <tr>
                            <th>Receipt</th>
                            <th>Time</th>
                            <th>Items</th>
                            <th>Amount</th>
                            <th>Payment</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${reportData.transactions.map(t => `
                            <tr>
                                <td>${t.receiptNumber}</td>
                                <td>${Utils.formatTime(t.createdAt)}</td>
                                <td>${t.items?.map(i => `${i.name} (${i.quantity}kg)`).join(', ') || '-'}</td>
                                <td>${Utils.formatCurrency(t.total)}</td>
                                <td>${t.paymentMethod.toUpperCase()}</td>
                            </tr>
                        `).join('')}
                    </tbody>
                    <tfoot>
                        <tr class="total-row">
                            <td colspan="3">TOTAL</td>
                            <td>${Utils.formatCurrency(reportData.totalRevenue)}</td>
                            <td></td>
                        </tr>
                    </tfoot>
                </table>
                
                <div class="footer">
                    <p>Bashan Animal Feeds — Quality Feeds Since 2015</p>
                    <p>This is an automatically generated report.</p>
                </div>
                
                <div style="text-align: center; margin-top: 20px;">
                    <button onclick="window.print()" style="padding: 10px 30px; background: #4CAF50; color: white; border: none; border-radius: 5px; cursor: pointer; font-size: 16px;">
                        🖨️ Print / Save as PDF
                    </button>
                </div>
            </body>
            </html>
        `);
        
        printWindow.document.close();
    }
}

const reportSystem = new ReportSystem();