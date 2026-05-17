const RESTAURANTS = [
  {
    id: 1,
    name: "The Golden Grill",
    cuisine: "American Steakhouse",
    category: "american",
    location: "Downtown District",
    distance: "1.2 km",
    time: "35–45 min",
    rating: 4.9,
    minOrder: 25,
    image: "https://images.unsplash.com/photo-1544025162-d76694265947?w=700&q=72&auto=format&fit=crop",
    description: "Premium dry-aged steaks and classic American fare in an intimate setting.",
    items: [
      { id: 101, name: "Prime Ribeye 300g", desc: "28-day dry-aged, served with truffle butter and roasted garlic", price: 42.00, category: "Steaks", image: "https://images.unsplash.com/photo-1546964124-0cce460f38ef?w=450&q=70&auto=format&fit=crop" },
      { id: 102, name: "Wagyu Beef Burger", desc: "A5 wagyu patty, aged cheddar, caramelised onion, brioche bun", price: 28.00, category: "Burgers", image: "https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=450&q=70&auto=format&fit=crop" },
      { id: 103, name: "BBQ Baby Back Ribs", desc: "Slow-smoked 12 hours, hickory BBQ glaze, coleslaw", price: 34.00, category: "Mains", image: "https://images.unsplash.com/photo-1544025162-d76694265947?w=450&q=70&auto=format&fit=crop" },
      { id: 104, name: "Lobster Mac & Cheese", desc: "Maine lobster, aged gruyère, black truffle, sourdough crust", price: 38.00, category: "Mains", image: "https://images.unsplash.com/photo-1543339308-43e59d6b73a6?w=450&q=70&auto=format&fit=crop" },
      { id: 105, name: "Caesar Salad", desc: "Romaine hearts, house-made dressing, parmesan crisp, anchovies", price: 16.00, category: "Starters", image: "https://images.unsplash.com/photo-1546793665-c74683f339c1?w=450&q=70&auto=format&fit=crop" },
      { id: 106, name: "New York Cheesecake", desc: "Classic baked cheesecake, berry compote, almond crumble", price: 14.00, category: "Desserts", image: "https://images.unsplash.com/photo-1533134242443-d4fd215305ad?w=450&q=70&auto=format&fit=crop" },
    ]
  },
  {
    id: 2,
    name: "Sakura Omakase",
    cuisine: "Japanese Fine Dining",
    category: "japanese",
    location: "Midtown East",
    distance: "2.4 km",
    time: "40–55 min",
    rating: 4.8,
    minOrder: 30,
    image: "https://images.unsplash.com/photo-1579871494447-9811cf80d66c?w=700&q=72&auto=format&fit=crop",
    description: "Authentic Japanese cuisine featuring premium sushi, sashimi, and omakase experiences.",
    items: [
      { id: 201, name: "Omakase Sushi Set (10pc)", desc: "Chef's selection of premium nigiri — tuna, salmon, yellowtail, scallop", price: 55.00, category: "Sushi", image: "https://images.unsplash.com/photo-1579584425555-c3ce17fd4351?w=450&q=70&auto=format&fit=crop" },
      { id: 202, name: "Sashimi Platter", desc: "15 slices of premium otoro, sake, and hamachi sashimi", price: 48.00, category: "Sashimi", image: "https://images.unsplash.com/photo-1579584425555-c3ce17fd4351?w=450&q=70&auto=format&fit=crop" },
      { id: 203, name: "Wagyu Shabu Shabu", desc: "A5 wagyu, seasonal vegetables, ponzu and sesame dipping sauces", price: 62.00, category: "Hot Pot", image: "https://images.unsplash.com/photo-1569558163086-5e17e62e75ee?w=450&q=70&auto=format&fit=crop" },
      { id: 204, name: "Lobster Miso Ramen", desc: "Rich tonkotsu broth, whole lobster tail, nori, soft egg, bamboo", price: 36.00, category: "Ramen", image: "https://images.unsplash.com/photo-1569718212165-3a8278d5f624?w=450&q=70&auto=format&fit=crop" },
      { id: 205, name: "Dragon Roll (8pc)", desc: "Shrimp tempura, avocado, unagi glaze, tobiko", price: 24.00, category: "Sushi", image: "https://images.unsplash.com/photo-1553621042-f6e147245754?w=450&q=70&auto=format&fit=crop" },
      { id: 206, name: "Matcha Mochi Ice Cream", desc: "Handmade mochi, ceremonial-grade matcha, red bean paste", price: 12.00, category: "Desserts", image: "https://images.unsplash.com/photo-1563805042-7684c019e1cb?w=450&q=70&auto=format&fit=crop" },
    ]
  },
  {
    id: 3,
    name: "Trattoria Venezia",
    cuisine: "Italian",
    category: "italian",
    location: "Little Italy Quarter",
    distance: "0.8 km",
    time: "25–35 min",
    rating: 4.7,
    minOrder: 20,
    image: "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=700&q=72&auto=format&fit=crop",
    description: "Authentic Venetian recipes handed down through generations, made with imported Italian ingredients.",
    items: [
      { id: 301, name: "Tagliatelle al Tartufo", desc: "Fresh egg tagliatelle, black truffle shavings, parmigiano-reggiano", price: 32.00, category: "Pasta", image: "https://images.unsplash.com/photo-1473093226795-af9932fe5856?w=450&q=70&auto=format&fit=crop" },
      { id: 302, name: "Margherita Napoletana", desc: "San Marzano tomatoes, buffalo mozzarella, fresh basil, EVOO", price: 22.00, category: "Pizza", image: "https://images.unsplash.com/photo-1574071318508-1cdbab80d002?w=450&q=70&auto=format&fit=crop" },
      { id: 303, name: "Risotto ai Frutti di Mare", desc: "Arborio rice, mixed seafood, saffron, white wine reduction", price: 36.00, category: "Risotto", image: "https://images.unsplash.com/photo-1534422298391-e4f8c172dddb?w=450&q=70&auto=format&fit=crop" },
      { id: 304, name: "Branzino al Forno", desc: "Whole roasted sea bass, lemon, capers, cherry tomatoes, olives", price: 38.00, category: "Mains", image: "https://images.unsplash.com/photo-1535399831218-d5bd36d1a6b3?w=450&q=70&auto=format&fit=crop" },
      { id: 305, name: "Antipasto della Casa", desc: "Prosciutto di Parma, burrata, olives, grilled vegetables, bruschetta", price: 24.00, category: "Starters", image: "https://images.unsplash.com/photo-1551024709-8f23befc6f87?w=450&q=70&auto=format&fit=crop" },
      { id: 306, name: "Tiramisù Classico", desc: "House-made with Mascarpone, savoiardi, espresso, Marsala", price: 14.00, category: "Desserts", image: "https://images.unsplash.com/photo-1571877227200-a0d98ea607e9?w=450&q=70&auto=format&fit=crop" },
    ]
  },
  {
    id: 4,
    name: "Spice Garden",
    cuisine: "Indian",
    category: "indian",
    location: "Spice Market Lane",
    distance: "3.1 km",
    time: "40–50 min",
    rating: 4.8,
    minOrder: 20,
    image: "https://images.unsplash.com/photo-1585937421612-70a008356fbe?w=700&q=72&auto=format&fit=crop",
    description: "North and South Indian cuisine cooked with freshly ground spices and traditional clay ovens.",
    items: [
      { id: 401, name: "Lamb Rogan Josh", desc: "Slow-braised Kashmiri lamb, whole spices, saffron, fried onion", price: 28.00, category: "Curries", image: "https://images.unsplash.com/photo-1574653853027-5382a3d23a15?w=450&q=70&auto=format&fit=crop" },
      { id: 402, name: "Butter Chicken Masala", desc: "Tandoor chicken, rich tomato-cream sauce, fenugreek, naan", price: 24.00, category: "Curries", image: "https://images.unsplash.com/photo-1588166524941-3bf61a9c41db?w=450&q=70&auto=format&fit=crop" },
      { id: 403, name: "Seekh Kebab Platter", desc: "Minced lamb seekh, mint chutney, pickled onion, charred naan", price: 22.00, category: "Tandoor", image: "https://images.unsplash.com/photo-1606491956689-2ea866880c84?w=450&q=70&auto=format&fit=crop" },
      { id: 404, name: "Paneer Makhani", desc: "Fresh cottage cheese in velvety spiced tomato-butter sauce", price: 20.00, category: "Vegetarian", image: "https://images.unsplash.com/photo-1565557623262-b51c2513a641?w=450&q=70&auto=format&fit=crop" },
      { id: 405, name: "Hyderabadi Biryani", desc: "Slow-dum basmati rice, saffron, caramelised onion, raita", price: 26.00, category: "Rice", image: "https://images.unsplash.com/photo-1563379091339-03246963d929?w=450&q=70&auto=format&fit=crop" },
      { id: 406, name: "Gulab Jamun", desc: "Milk solids dumplings in rose water sugar syrup, pistachio", price: 10.00, category: "Desserts", image: "https://images.unsplash.com/photo-1589301760014-d929f3979dbc?w=450&q=70&auto=format&fit=crop" },
    ]
  },
  {
    id: 5,
    name: "Dragon Palace",
    cuisine: "Chinese",
    category: "chinese",
    location: "Chinatown",
    distance: "1.9 km",
    time: "30–40 min",
    rating: 4.6,
    minOrder: 18,
    image: "https://images.unsplash.com/photo-1563245372-f21724e3856d?w=700&q=72&auto=format&fit=crop",
    description: "Cantonese and Sichuan classics from a family kitchen with over 30 years of heritage.",
    items: [
      { id: 501, name: "Peking Duck (Half)", desc: "Whole roasted duck, mandarin pancakes, hoisin, cucumber, scallion", price: 44.00, category: "Signature", image: "https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=450&q=70&auto=format&fit=crop" },
      { id: 502, name: "Dim Sum Basket (12pc)", desc: "Har gow, siu mai, char siu bao, pineapple bun, turnip cake", price: 26.00, category: "Dim Sum", image: "https://images.unsplash.com/photo-1563245372-f21724e3856d?w=450&q=70&auto=format&fit=crop" },
      { id: 503, name: "Sichuan Mapo Tofu", desc: "Silken tofu, fermented black bean, chilli oil, Sichuan peppercorn", price: 18.00, category: "Vegetarian", image: "https://images.unsplash.com/photo-1547592180-85f173990554?w=450&q=70&auto=format&fit=crop" },
      { id: 504, name: "Kung Pao Chicken", desc: "Wok-tossed chicken, roasted peanuts, dried chilli, Sichuan pepper", price: 22.00, category: "Mains", image: "https://images.unsplash.com/photo-1604908176997-125f25cc6f3d?w=450&q=70&auto=format&fit=crop" },
      { id: 505, name: "XO Seafood Fried Rice", desc: "Wok-fried jasmine rice, premium XO sauce, mixed seafood", price: 24.00, category: "Rice & Noodles", image: "https://images.unsplash.com/photo-1603133872878-684f208fb84b?w=450&q=70&auto=format&fit=crop" },
      { id: 506, name: "Mango Pudding", desc: "Silky Alphonso mango pudding, evaporated milk, fresh mango", price: 10.00, category: "Desserts", image: "https://images.unsplash.com/photo-1551024709-8f23befc6f87?w=450&q=70&auto=format&fit=crop" },
    ]
  },
  {
    id: 6,
    name: "Mezze & More",
    cuisine: "Mediterranean",
    category: "mediterranean",
    location: "Harbour View",
    distance: "2.7 km",
    time: "35–50 min",
    rating: 4.7,
    minOrder: 22,
    image: "https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=700&q=72&auto=format&fit=crop",
    description: "A sun-drenched journey through Greece, Lebanon, Turkey, and Morocco on one beautiful table.",
    items: [
      { id: 601, name: "Mezze Grand Platter", desc: "Hummus, baba ganoush, tabbouleh, falafel, pita, vine leaves", price: 34.00, category: "Mezze", image: "https://images.unsplash.com/photo-1473093226795-af9932fe5856?w=450&q=70&auto=format&fit=crop" },
      { id: 602, name: "Lamb Shawarma Wrap", desc: "Slow-rotisserie lamb, garlic sauce, pickles, sumac, flatbread", price: 20.00, category: "Wraps", image: "https://images.unsplash.com/photo-1561043433-aaf687c4cf04?w=450&q=70&auto=format&fit=crop" },
      { id: 603, name: "Grilled Octopus", desc: "Char-grilled octopus, olive oil, lemon, capers, fresh herbs", price: 32.00, category: "Seafood", image: "https://images.unsplash.com/photo-1565299585323-38d6b0865b47?w=450&q=70&auto=format&fit=crop" },
      { id: 604, name: "Moroccan Lamb Tagine", desc: "Slow-braised lamb shoulder, preserved lemon, apricot, ras el hanout", price: 30.00, category: "Mains", image: "https://images.unsplash.com/photo-1574653853027-5382a3d23a15?w=450&q=70&auto=format&fit=crop" },
      { id: 605, name: "Halloumi Saganaki", desc: "Pan-fried halloumi, honey, sesame, pomegranate, fresh mint", price: 18.00, category: "Starters", image: "https://images.unsplash.com/photo-1559847844-5315695dadae?w=450&q=70&auto=format&fit=crop" },
      { id: 606, name: "Baklava Selection", desc: "Pistachio and walnut baklava, rose water syrup, clotted cream", price: 14.00, category: "Desserts", image: "https://images.unsplash.com/photo-1519676867240-f03562e64548?w=450&q=70&auto=format&fit=crop" },
    ]
  },
  {
    id: 7,
    name: "Casa Fuego",
    cuisine: "Mexican",
    category: "mexican",
    location: "West End",
    distance: "1.5 km",
    time: "25–35 min",
    rating: 4.6,
    minOrder: 15,
    image: "https://images.unsplash.com/photo-1615870216519-2f9fa575fa5c?w=700&q=72&auto=format&fit=crop",
    description: "Vibrant Mexican street food and traditional recipes from Oaxaca and Mexico City.",
    items: [
      { id: 701, name: "Birria Tacos (4pc)", desc: "Slow-braised beef, consommé, diced onion, cilantro, salsa roja", price: 22.00, category: "Tacos", image: "https://images.unsplash.com/photo-1565299585323-38d6b0865b47?w=450&q=70&auto=format&fit=crop" },
      { id: 702, name: "Smoked Brisket Burrito", desc: "12-hour smoked brisket, black beans, rice, pico, crema, cheese", price: 20.00, category: "Burritos", image: "https://images.unsplash.com/photo-1626700051175-6818013e1d4f?w=450&q=70&auto=format&fit=crop" },
      { id: 703, name: "Guacamole & Chips", desc: "Freshly smashed Hass avocado, lime, jalapeño, pomegranate, totopos", price: 14.00, category: "Starters", image: "https://images.unsplash.com/photo-1553909489-cd47e0907980?w=450&q=70&auto=format&fit=crop" },
      { id: 704, name: "Chiles en Nogada", desc: "Poblano stuffed with picadillo, walnut cream sauce, pomegranate, parsley", price: 26.00, category: "Mains", image: "https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?w=450&q=70&auto=format&fit=crop" },
      { id: 705, name: "Enchiladas Verdes", desc: "Corn tortillas, tomatillo sauce, pulled chicken, crema, cotija", price: 20.00, category: "Mains", image: "https://images.unsplash.com/photo-1529042410759-befb1204b468?w=450&q=70&auto=format&fit=crop" },
      { id: 706, name: "Churros con Chocolate", desc: "Crispy cinnamon churros, dark chocolate dipping sauce", price: 12.00, category: "Desserts", image: "https://images.unsplash.com/photo-1541344999736-83eca272f6fc?w=450&q=70&auto=format&fit=crop" },
    ]
  },
  {
    id: 8,
    name: "Seoul Kitchen",
    cuisine: "Korean BBQ",
    category: "japanese",
    location: "K-Town District",
    distance: "2.2 km",
    time: "30–45 min",
    rating: 4.9,
    minOrder: 25,
    image: "https://images.unsplash.com/photo-1590301157890-4810ed352733?w=700&q=72&auto=format&fit=crop",
    description: "Authentic Korean BBQ and comfort food. Premium meats, bold flavours, and exceptional banchan.",
    items: [
      { id: 801, name: "Galbi (Short Ribs)", desc: "Marinated prime beef short ribs, ssam sauce, rice, banchan", price: 38.00, category: "BBQ", image: "https://images.unsplash.com/photo-1544025162-d76694265947?w=450&q=70&auto=format&fit=crop" },
      { id: 802, name: "Samgyeopsal (Pork Belly)", desc: "Grilled thick-cut pork belly, garlic, kimchi, ssamjang, perilla leaf", price: 28.00, category: "BBQ", image: "https://images.unsplash.com/photo-1529042410759-befb1204b468?w=450&q=70&auto=format&fit=crop" },
      { id: 803, name: "Bibimbap Dolsot", desc: "Stone pot rice, mixed vegetables, gochujang, fried egg, bulgogi", price: 22.00, category: "Rice", image: "https://images.unsplash.com/photo-1590301157890-4810ed352733?w=450&q=70&auto=format&fit=crop" },
      { id: 804, name: "Kimchi Jjigae", desc: "Spicy fermented kimchi stew, pork belly, tofu, sesame oil, rice", price: 18.00, category: "Soups", image: "https://images.unsplash.com/photo-1547592180-85f173990554?w=450&q=70&auto=format&fit=crop" },
      { id: 805, name: "Japchae", desc: "Glass noodles, wok-tossed vegetables, sesame, soy-glazed beef", price: 20.00, category: "Noodles", image: "https://images.unsplash.com/photo-1569718212165-3a8278d5f624?w=450&q=70&auto=format&fit=crop" },
      { id: 806, name: "Bingsu (Shaved Ice)", desc: "Matcha or strawberry bingsu, sweetened condensed milk, red bean, mochi", price: 14.00, category: "Desserts", image: "https://images.unsplash.com/photo-1563805042-7684c019e1cb?w=450&q=70&auto=format&fit=crop" },
    ]
  }
];

// ========== ADDITIONAL CONTENT ==========
const TESTIMONIALS = [
  { name: "Olivia Bennett", role: "Food Critic", text: "Savoria has rewritten what 'delivery' means. Every plate arrives like it just left the pass — temperature, texture, presentation. Faultless.", rating: 5, avatar: "https://i.pravatar.cc/120?img=47" },
  { name: "Marcus Reyes", role: "Restaurateur", text: "The attention to detail is staggering. From packaging to rider professionalism, this is luxury hospitality on wheels.", rating: 5, avatar: "https://i.pravatar.cc/120?img=12" },
  { name: "Aiko Tanaka", role: "Travel Writer", text: "I order from Sakura Omakase weekly. The omakase set arrives chilled, perfectly arranged — it feels like dining at the counter.", rating: 5, avatar: "https://i.pravatar.cc/120?img=32" },
  { name: "Jonathan Pierce", role: "Sommelier", text: "Pairs beautifully with my home cellar. Their service feels considered, intentional, never rushed.", rating: 4, avatar: "https://i.pravatar.cc/120?img=68" },
];

const CHEFS = [
  { name: "Élise Marchand", title: "Executive Chef · Le Petit Jardin", img: "https://images.unsplash.com/photo-1595273670150-bd0c3c392e46?w=600&q=90&auto=format&fit=crop&crop=face", quote: "Cooking is the most direct expression of generosity." },
  { name: "Hiroshi Tanaka", title: "Master Itamae · Sakura Omakase", img: "https://images.unsplash.com/photo-1622021142947-da7dedc7c39a?w=600&q=90&auto=format&fit=crop&crop=face", quote: "Respect the ingredient. The rest follows." },
  { name: "Marco Bellini", title: "Chef Patron · Trattoria Dorato", img: "https://images.unsplash.com/photo-1607631568010-a87245c0daf8?w=600&q=90&auto=format&fit=crop&crop=face", quote: "Italian food is honest. Don't hide behind sauces." },
  { name: "Sienna Cole", title: "Pastry Chef · The Golden Grill", img: "https://images.unsplash.com/photo-1559054663-e8d23213f55c?w=600&q=90&auto=format&fit=crop&crop=face", quote: "Dessert is the last word — make it count." },
];

const FAQS = [
  { q: "How long does delivery take?", a: "Most orders arrive within 30–45 minutes. Each restaurant displays its estimated time on the menu page, and you can track your order live from your dashboard." },
  { q: "Is my payment information secure?", a: "Absolutely. All transactions are processed over 256-bit SSL encryption and routed through PCI-DSS compliant gateways. Your card details are never stored on our servers." },
  { q: "Can I edit or cancel an order?", a: "You may cancel within 2 minutes of placing the order, before the kitchen accepts it. Once preparation begins, modifications are no longer possible." },
  { q: "Do you offer dietary options?", a: "Yes — every menu lists vegetarian, vegan, gluten-free, and allergen information. You can leave special instructions during checkout." },
  { q: "What if my order arrives damaged?", a: "We offer a 100% satisfaction guarantee. Contact support within 30 minutes of delivery and we'll refund or re-deliver, no questions asked." },
];

const TOP_PICKS = [
  { id: 102, restaurantId: 1 }, { id: 104, restaurantId: 1 },
  { id: 201, restaurantId: 2 }, { id: 301, restaurantId: 3 },
];

// Seed reviews for the public Reviews page
const SEED_REVIEWS = [
  { id: 'r1', name: 'Olivia B.', restaurant: 'The Golden Grill', rating: 5, text: 'The ribeye was exquisite — perfectly rested and bursting with flavour. Delivered hot.', date: 'May 02, 2024', avatar: 'https://i.pravatar.cc/80?img=47' },
  { id: 'r2', name: 'Aiko T.', restaurant: 'Sakura Omakase', rating: 5, text: 'Pristine sashimi, beautifully presented. Felt like dining at the counter.', date: 'Apr 28, 2024', avatar: 'https://i.pravatar.cc/80?img=32' },
  { id: 'r3', name: 'Marcus R.', restaurant: 'Trattoria Dorato', rating: 5, text: 'Truffle pasta — silky, fragrant, just right. Will reorder weekly.', date: 'Apr 22, 2024', avatar: 'https://i.pravatar.cc/80?img=12' },
  { id: 'r4', name: 'Jonathan P.', restaurant: 'Le Petit Jardin', rating: 4, text: 'Refined French classics. Sauce was a touch heavy but flavours were spot-on.', date: 'Apr 18, 2024', avatar: 'https://i.pravatar.cc/80?img=68' },
];

// ========== RESTAURANTS HYDRATION: localStorage first, then SQL Server sync ==========
// Phase 1 (sync): restore from localStorage immediately so page isn't blank
try {
  const _savedR = localStorage.getItem('savoriaRestaurants');
  if (_savedR) {
    const arr = JSON.parse(_savedR);
    if (Array.isArray(arr) && arr.length) {
      RESTAURANTS.length = 0;
      arr.forEach(r => RESTAURANTS.push(r));
    }
  }
} catch (e) { console.warn('restaurants localStorage hydrate failed', e); }

// Phase 2 (async): pull active restaurants from SQL Server after DOM ready
// Merges new DB entries without wiping seed items; re-renders customer view.
document.addEventListener('DOMContentLoaded', function () {
  if (!window.SavoriaAPI || typeof window.SavoriaAPI.getRestaurants !== 'function') return;
  window.SavoriaAPI.getRestaurants().then(function (res) {
    if (!res.ok || !Array.isArray(res.data) || !res.data.length) return;
    var dbList = res.data.filter(function (r) { return !r.status || r.status === 'active'; });
    dbList.forEach(function (dbR) {
      var mapped = {
        id: dbR.restaurant_id, name: dbR.name, cuisine: dbR.cuisine || '',
        category: dbR.category || 'other', location: dbR.location || '',
        distance: '— km', time: '30–45 min',
        rating: Number(dbR.rating) || 0, minOrder: 15,
        image: 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=700&q=72&auto=format&fit=crop',
        description: dbR.description || '', status: dbR.status || 'active', items: []
      };
      var existing = RESTAURANTS.find(function (x) { return x.name === dbR.name; });
      if (existing) {
        // Keep seed items; update metadata from DB
        mapped.items = existing.items || [];
        mapped.image = existing.image || mapped.image;
        mapped.distance = existing.distance || mapped.distance;
        mapped.time = existing.time || mapped.time;
        mapped.minOrder = existing.minOrder || mapped.minOrder;
        Object.assign(existing, mapped);
      } else {
        RESTAURANTS.push(mapped);
      }
    });
    try { localStorage.setItem('savoriaRestaurants', JSON.stringify(RESTAURANTS)); } catch (_) {}
    if (typeof renderRestaurants === 'function') renderRestaurants(RESTAURANTS);
    if (typeof window.admRenderRestaurants === 'function') window.admRenderRestaurants();
  }).catch(function () { /* backend offline — localStorage list already in use */ });
}, { once: true });
