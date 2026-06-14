// ============================================================
// seed-data.js — Generates realistic mock data
// Run with: npm run seed
// ============================================================

const db = require('./db');

// ---- Sample Data Arrays ----

const firstNames = [
  'Aarav', 'Priya', 'Rohan', 'Sneha', 'Vikram', 'Ananya', 'Arjun', 'Kavya',
  'Rahul', 'Meera', 'Aditya', 'Ishita', 'Karan', 'Nisha', 'Sameer',
  'Divya', 'Nikhil', 'Pooja', 'Rishi', 'Tanvi', 'Amit', 'Shruti',
  'Varun', 'Neha', 'Siddharth', 'Ritika', 'Manish', 'Aisha', 'Deepak',
  'Sakshi', 'Rajesh', 'Simran', 'Harsh', 'Kriti', 'Gaurav', 'Anjali',
  'Mohit', 'Swati', 'Vivek', 'Riya', 'Akash', 'Pallavi', 'Suresh',
  'Megha', 'Tarun', 'Bhavna', 'Jay', 'Komal', 'Pankaj', 'Sonal'
];

const lastNames = [
  'Sharma', 'Patel', 'Singh', 'Kumar', 'Gupta', 'Reddy', 'Joshi',
  'Mehta', 'Verma', 'Iyer', 'Nair', 'Chopra', 'Malhotra', 'Banerjee',
  'Das', 'Kapoor', 'Agarwal', 'Bhat', 'Rao', 'Shah'
];

const cities = ['Mumbai', 'Delhi', 'Bangalore', 'Chennai', 'Hyderabad', 'Pune', 'Kolkata', 'Jaipur'];

const products = [
  'Classic White Tee', 'Slim Fit Jeans', 'Summer Floral Dress', 'Leather Jacket',
  'Cotton Kurta Set', 'Denim Shorts', 'Silk Saree', 'Casual Sneakers',
  'Formal Blazer', 'Linen Trousers', 'Embroidered Dupatta', 'Sports Hoodie',
  'Maxi Skirt', 'Polo Shirt', 'Chino Pants', 'Ethnic Lehenga',
  'Running Shoes', 'Aviator Sunglasses', 'Canvas Tote Bag', 'Wool Scarf'
];

// ---- Helper Functions ----

function randomFrom(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function randomBetween(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function randomDate(daysAgo) {
  const date = new Date();
  date.setDate(date.getDate() - Math.floor(Math.random() * daysAgo));
  return date.toISOString().split('T')[0];
}

// Assign segment tags based on customer behavior
function getSegmentTags(totalSpent, orderCount, lastOrderDate) {
  const tags = [];
  const daysSinceLastOrder = Math.floor((Date.now() - new Date(lastOrderDate)) / (1000 * 60 * 60 * 24));

  if (totalSpent > 15000) tags.push('high-spender');
  if (totalSpent < 3000) tags.push('low-spender');
  if (orderCount >= 5) tags.push('frequent-buyer');
  if (orderCount === 1) tags.push('one-time');
  if (daysSinceLastOrder > 60) tags.push('at-risk');
  if (daysSinceLastOrder <= 14) tags.push('recent');
  if (daysSinceLastOrder <= 30 && orderCount >= 3) tags.push('loyal');
  if (orderCount <= 1 && daysSinceLastOrder <= 30) tags.push('new');

  return tags;
}

// ---- Seed the Database ----

function seed() {
  console.log('🌱 Seeding database with sample data...\n');

  // Clear existing data
  db.exec('DELETE FROM communications');
  db.exec('DELETE FROM campaigns');
  db.exec('DELETE FROM orders');
  db.exec('DELETE FROM customers');

  const insertCustomer = db.prepare(`
    INSERT INTO customers (name, email, phone, city, segment_tags, total_spent, order_count, last_order_date)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertOrder = db.prepare(`
    INSERT INTO orders (customer_id, amount, products, order_date, status)
    VALUES (?, ?, ?, ?, ?)
  `);

  // Use a transaction for better performance
  const seedAll = db.transaction(() => {
    for (let i = 0; i < 50; i++) {
      const first = firstNames[i];
      const last = randomFrom(lastNames);
      const name = `${first} ${last}`;
      const email = `${first.toLowerCase()}.${last.toLowerCase()}@email.com`;
      const phone = `+91${randomBetween(7000000000, 9999999999)}`;
      const city = randomFrom(cities);

      // Generate 1-8 orders per customer
      const numOrders = randomBetween(1, 8);
      let totalSpent = 0;
      const orderDates = [];

      // We'll insert orders after inserting the customer
      const orderData = [];
      for (let j = 0; j < numOrders; j++) {
        const numProducts = randomBetween(1, 3);
        const orderProducts = [];
        let orderAmount = 0;

        for (let k = 0; k < numProducts; k++) {
          const product = randomFrom(products);
          const price = randomBetween(500, 8000);
          orderProducts.push(product);
          orderAmount += price;
        }

        const orderDate = randomDate(180); // Within last 6 months
        orderDates.push(orderDate);
        totalSpent += orderAmount;

        orderData.push({
          amount: orderAmount,
          products: JSON.stringify(orderProducts),
          orderDate: orderDate,
          status: Math.random() > 0.05 ? 'completed' : 'returned'
        });
      }

      // Find most recent order date
      orderDates.sort((a, b) => new Date(b) - new Date(a));
      const lastOrderDate = orderDates[0];

      // Get segment tags
      const tags = getSegmentTags(totalSpent, numOrders, lastOrderDate);

      // Insert customer
      const result = insertCustomer.run(
        name, email, phone, city,
        JSON.stringify(tags),
        Math.round(totalSpent),
        numOrders,
        lastOrderDate
      );

      const customerId = result.lastInsertRowid;

      // Insert their orders
      for (const order of orderData) {
        insertOrder.run(
          customerId,
          order.amount,
          order.products,
          order.orderDate,
          order.status
        );
      }
    }
  });

  seedAll();

  // Print summary
  const customerCount = db.prepare('SELECT COUNT(*) as count FROM customers').get();
  const orderCount = db.prepare('SELECT COUNT(*) as count FROM orders').get();

  console.log(`✅ Created ${customerCount.count} customers`);
  console.log(`✅ Created ${orderCount.count} orders`);

  // Show segment distribution
  const customers = db.prepare('SELECT segment_tags FROM customers').all();
  const tagCounts = {};
  for (const c of customers) {
    const tags = JSON.parse(c.segment_tags);
    for (const tag of tags) {
      tagCounts[tag] = (tagCounts[tag] || 0) + 1;
    }
  }
  console.log('\n📊 Segment Distribution:');
  for (const [tag, count] of Object.entries(tagCounts).sort((a, b) => b[1] - a[1])) {
    console.log(`   ${tag}: ${count} customers`);
  }

  console.log('\n🎉 Seed complete!');
}

seed();
