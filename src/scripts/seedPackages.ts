import "dotenv/config";
import { getDB, connectDB, closeDB } from "../infrastructure/db.js";
import {
  createPackageSchema,
  type PackageDocument,
} from "../modules/package/package.model.js";

interface SeedDefinition {
  name: string;
  description: string;
  category: string;
  pricePerPerson: number;
  minGuests: number;
}

interface SeedMenuItem {
  name: string;
  description: string;
  category: string;
}

interface SeedMenuItemWithImage extends SeedMenuItem {
  image: string;
}

// 70 distinct food photos (12 per original category + 10 for Marriage Anniversary), all verified reachable.
const PACKAGE_IMAGES: Record<string, string[]> = {
  Wedding: [
    "https://www.themealdb.com/images/media/meals/8rfd4q1764112993.jpg",
    "https://www.themealdb.com/images/media/meals/13fg4j1764441982.jpg",
    "https://www.themealdb.com/images/media/meals/jgl9qq1764437635.jpg",
    "https://www.themealdb.com/images/media/meals/kgfh3q1763075438.jpg",
    "https://www.themealdb.com/images/media/meals/44bzep1761848278.jpg",
    "https://www.themealdb.com/images/media/meals/5tf8j11782236249.jpg",
    "https://www.themealdb.com/images/media/meals/04axct1763793018.jpg",
    "https://www.themealdb.com/images/media/meals/8xuvhj1763794991.jpg",
    "https://www.themealdb.com/images/media/meals/p9tebp1764118792.jpg",
    "https://www.themealdb.com/images/media/meals/ttfxxn1762773067.jpg",
    "https://www.themealdb.com/images/media/meals/jyylmo1763790808.jpg",
    "https://www.themealdb.com/images/media/meals/ampz9v1763787134.jpg",
  ],
  Corporate: [
    "https://www.themealdb.com/images/media/meals/vdwloy1713225718.jpg",
    "https://www.themealdb.com/images/media/meals/020z181619788503.jpg",
    "https://www.themealdb.com/images/media/meals/nmxec11782498644.jpg",
    "https://www.themealdb.com/images/media/meals/9ya6o71780262651.jpg",
    "https://www.themealdb.com/images/media/meals/sypxpx1515365095.jpg",
    "https://www.themealdb.com/images/media/meals/sbx7n71587673021.jpg",
    "https://www.themealdb.com/images/media/meals/usywpp1511189717.jpg",
    "https://www.themealdb.com/images/media/meals/0jv5gx1661040802.jpg",
    "https://www.themealdb.com/images/media/meals/uquqtu1511178042.jpg",
    "https://www.themealdb.com/images/media/meals/xutquv1505330523.jpg",
    "https://www.themealdb.com/images/media/meals/xr0n4r1576788363.jpg",
    "https://www.themealdb.com/images/media/meals/wtsvxx1511296896.jpg",
  ],
  Birthday: [
    "https://www.themealdb.com/images/media/meals/wkhg581762773124.jpg",
    "https://www.themealdb.com/images/media/meals/a4kgf21763075288.jpg",
    "https://www.themealdb.com/images/media/meals/q47rkb1762324620.jpg",
    "https://www.themealdb.com/images/media/meals/adxcbq1619787919.jpg",
    "https://www.themealdb.com/images/media/meals/xvsurr1511719182.jpg",
    "https://www.themealdb.com/images/media/meals/c0gmo31766594751.jpg",
    "https://www.themealdb.com/images/media/meals/wxywrq1468235067.jpg",
    "https://www.themealdb.com/images/media/meals/stnxzp1784835840.jpg",
    "https://www.themealdb.com/images/media/meals/ax643t1784731109.jpg",
    "https://www.themealdb.com/images/media/meals/p277uc1764109195.jpg",
    "https://www.themealdb.com/images/media/meals/y4t9zg1777628842.jpg",
    "https://www.themealdb.com/images/media/meals/dokbyt1779645030.jpg",
  ],
  Outdoor: [
    "https://www.themealdb.com/images/media/meals/dxs5t71782678369.jpg",
    "https://www.themealdb.com/images/media/meals/diuub11782687570.jpg",
    "https://www.themealdb.com/images/media/meals/jc6oub1763196663.jpg",
    "https://www.themealdb.com/images/media/meals/e2kcut1782591669.jpg",
    "https://www.themealdb.com/images/media/meals/1548772327.jpg",
    "https://www.themealdb.com/images/media/meals/qqwhw51780093126.jpg",
    "https://www.themealdb.com/images/media/meals/5jdtie1763289302.jpg",
    "https://www.themealdb.com/images/media/meals/fg7d641784666908.jpg",
    "https://www.themealdb.com/images/media/meals/x0mreq1784577446.jpg",
    "https://www.themealdb.com/images/media/meals/tvvxpv1511191952.jpg",
    "https://www.themealdb.com/images/media/meals/rvtvuw1511190488.jpg",
    "https://www.themealdb.com/images/media/meals/zdyurx1783801146.jpg",
  ],
  "Family Gathering": [
    "https://www.themealdb.com/images/media/meals/3m8yae1763257951.jpg",
    "https://www.themealdb.com/images/media/meals/tbj1bs1764118062.jpg",
    "https://www.themealdb.com/images/media/meals/zub3s91764110535.jpg",
    "https://www.themealdb.com/images/media/meals/02s6gc1763799560.jpg",
    "https://www.themealdb.com/images/media/meals/flrajf1762341295.jpg",
    "https://www.themealdb.com/images/media/meals/urtpqw1487341253.jpg",
    "https://www.themealdb.com/images/media/meals/grhn401765687086.jpg",
    "https://www.themealdb.com/images/media/meals/se5vhk1764114880.jpg",
    "https://www.themealdb.com/images/media/meals/o2cd4r1764113576.jpg",
    "https://www.themealdb.com/images/media/meals/ymk7gt1783803106.jpg",
    "https://www.themealdb.com/images/media/meals/pa03n41777540582.jpg",
    "https://www.themealdb.com/images/media/meals/ejht7k1780092390.jpg",
  ],
  "Marriage Anniversary": [
    "https://www.themealdb.com/images/media/meals/4kzx4d1779554755.jpg",
    "https://www.themealdb.com/images/media/meals/xrttsx1487339558.jpg",
    "https://www.themealdb.com/images/media/meals/cr2kyr1763793839.jpg",
    "https://www.themealdb.com/images/media/meals/kos9av1699014767.jpg",
    "https://www.themealdb.com/images/media/meals/rsqwus1511640214.jpg",
    "https://www.themealdb.com/images/media/meals/yxsurp1511304301.jpg",
    "https://www.themealdb.com/images/media/meals/qptpvt1487339892.jpg",
    "https://www.themealdb.com/images/media/meals/ro8mzj1763800655.jpg",
    "https://www.themealdb.com/images/media/meals/wyxwsp1486979827.jpg",
    "https://www.themealdb.com/images/media/meals/5r5rvx1763287943.jpg",
  ],
};

// Dish-level photos for the embedded menu items. Each dish name maps to a
// matching food photo so cards never fall back to a generic icon.
const DISH_IMAGES: Record<string, string> = {
  // Rice & biryani
  "Kacchi Biryani": "https://www.themealdb.com/images/media/meals/4kzx4d1779554755.jpg",
  "Chicken Kacchi": "https://www.themealdb.com/images/media/meals/4kzx4d1779554755.jpg",
  "Chicken Biryani": "https://www.themealdb.com/images/media/meals/xrttsx1487339558.jpg",
  "Birthday Biryani": "https://www.themealdb.com/images/media/meals/zg2b9l1760524940.jpg",
  "Outdoor Kacchi": "https://www.themealdb.com/images/media/meals/xrttsx1487339558.jpg",
  "Morog Polao": "https://www.themealdb.com/images/media/meals/4kzx4d1779554755.jpg",
  "Saffron Rice": "https://www.themealdb.com/images/media/meals/cr2kyr1763793839.jpg",
  "Plain Polao": "https://www.themealdb.com/images/media/meals/kos9av1699014767.jpg",
  "Herb Rice": "https://www.themealdb.com/images/media/meals/5r5rvx1763287943.jpg",
  "Steamed Rice": "https://www.themealdb.com/images/media/meals/kw92t41604181871.jpg",
  "Vegetable Khichuri": "https://www.themealdb.com/images/media/meals/j8c1d51782772399.jpg",
  "Jorda": "https://www.themealdb.com/images/media/meals/rsqwus1511640214.jpg",
  "Chicken Fried Rice": "https://www.themealdb.com/images/media/meals/wuyd2h1765655837.jpg",

  // Chicken, meat & mains
  "Chicken Roast": "https://www.themealdb.com/images/media/meals/ro8mzj1763800655.jpg",
  "Chicken Korma": "https://www.themealdb.com/images/media/meals/yxsurp1511304301.jpg",
  "Chicken Curry": "https://www.themealdb.com/images/media/meals/wyxwsp1486979827.jpg",
  "Chicken Tikka": "https://www.themealdb.com/images/media/meals/qptpvt1487339892.jpg",
  "Chicken Lollipop": "https://www.themealdb.com/images/media/meals/feh9k21784665694.jpg",
  "BBQ Wings": "https://www.themealdb.com/images/media/meals/4hzyvq1763792564.jpg",
  "Beef Bhuna": "https://www.themealdb.com/images/media/meals/lqampv1762325397.jpg",
  "Seekh Kebab": "https://www.themealdb.com/images/media/meals/04axct1763793018.jpg",
  "Beef Chapli Kebab": "https://www.themealdb.com/images/media/meals/prjve31763486864.jpg",
  "Egg Curry": "https://www.themealdb.com/images/media/meals/g373701551450225.jpg",
  "Grilled Fish Fillet": "https://www.themealdb.com/images/media/meals/1548772327.jpg",
  "Grilled Chicken Sandwich": "https://www.themealdb.com/images/media/meals/sbx7n71587673021.jpg",
  "Mini Burgers": "https://www.themealdb.com/images/media/meals/vdwloy1713225718.jpg",
  "Kacchi Roll": "https://www.themealdb.com/images/media/meals/swo87v1763595282.jpg",

  // Pasta
  "Pasta Alfredo": "https://www.themealdb.com/images/media/meals/0jv5gx1661040802.jpg",
  "Creamy Pasta": "https://www.themealdb.com/images/media/meals/uquqtu1511178042.jpg",

  // Sides, salads, snacks & drinks
  "Borhani": "https://www.themealdb.com/images/media/meals/pjbaq11784731571.jpg",
  "Begun Bhorta": "https://www.themealdb.com/images/media/meals/y7h0lq1683208991.jpg",
  "Garden Salad": "https://www.themealdb.com/images/media/meals/bqx8mc1782684286.jpg",
  "Garden Pasta Salad": "https://www.themealdb.com/images/media/meals/wvqpwt1468339226.jpg",
  "Raita & Salad": "https://www.themealdb.com/images/media/meals/5q88l31784664151.jpg",
  "Aloo Bharta": "https://www.themealdb.com/images/media/meals/1550441882.jpg",
  "Tomato Chutney": "https://www.themealdb.com/images/media/meals/hkz4k71782590338.jpg",
  "Mixed Vegetable": "https://www.themealdb.com/images/media/meals/6vi2cv1763075785.jpg",
  "Dal Tadka": "https://www.themealdb.com/images/media/meals/wuxrtu1483564410.jpg",
  "Naan & Chutney": "https://www.themealdb.com/images/media/meals/5mfmh01780158856.jpg",
  "Garlic Bread": "https://www.themealdb.com/images/media/meals/lz9rw91779733434.jpg",
  "Crispy French Fries": "https://www.themealdb.com/images/media/meals/j223gc1784579841.jpg",
  "Vegetable Cutlet": "https://www.themealdb.com/images/media/meals/xjii2g1784836867.jpg",
  "Grilled Corn": "https://www.themealdb.com/images/media/meals/k1if4d1782589892.jpg",

  // Desserts & drinks
  "Shahi Firni": "https://www.themealdb.com/images/media/meals/xqwwpy1483908697.jpg",
  "Firni": "https://www.themealdb.com/images/media/meals/xqwwpy1483908697.jpg",
  "Mishti Doi": "https://www.themealdb.com/images/media/meals/u1gisz1784732667.jpg",
  "Roshogolla": "https://www.themealdb.com/images/media/meals/g6xb8m1764875029.jpg",
  "Fudgy Brownie": "https://www.themealdb.com/images/media/meals/yypvst1511386427.jpg",
  "Assorted Pastry": "https://www.themealdb.com/images/media/meals/wurrux1468416624.jpg",
  "Chocolate Cake Slice": "https://www.themealdb.com/images/media/meals/tqtywx1468317395.jpg",
  "Ice Cream Sundae": "https://www.themealdb.com/images/media/meals/1xscby1764790242.jpg",
  "Cupcake Assortment": "https://www.themealdb.com/images/media/meals/yh3sg71763741307.jpg",
  "Fresh Fruit Cup": "https://www.themealdb.com/images/media/meals/gkcdpl1764441325.jpg",
  "Seasonal Fruit Juice": "https://www.themealdb.com/images/media/meals/pjbaq11784731571.jpg",
  "Mint Lemonade": "https://www.themealdb.com/images/media/meals/pjbaq11784731571.jpg",
};

const MENUS: Record<string, SeedMenuItem[][]> = {
  Wedding: [
    [
      {
        name: "Kacchi Biryani",
        description: "Slow-cooked mutton kacchi with aromatic basmati rice and saffron.",
        category: "Main Course",
      },
      {
        name: "Borhani",
        description: "Chilled spiced yogurt drink with mint and a hint of mustard.",
        category: "Beverage",
      },
      {
        name: "Chicken Roast",
        description: "Tender roast chicken in a rich Mughlai gravy.",
        category: "Main Course",
      },
      {
        name: "Shahi Firni",
        description: "Creamy rose-scented rice pudding topped with pistachios.",
        category: "Dessert",
      },
    ],
    [
      {
        name: "Morog Polao",
        description: "Fragrant chicken pilaf with ghee, green chili and whole spices.",
        category: "Main Course",
      },
      {
        name: "Beef Bhuna",
        description: "Slow-braised beef in a dark caramelized onion gravy.",
        category: "Main Course",
      },
      {
        name: "Begun Bhorta",
        description: "Smoky mashed eggplant with mustard oil and green chili.",
        category: "Side",
      },
      {
        name: "Mishti Doi",
        description: "Caramelized sweet yogurt served chilled.",
        category: "Dessert",
      },
    ],
    [
      {
        name: "Saffron Rice",
        description: "Basmati rice tossed with saffron, fried onion and ghee.",
        category: "Main Course",
      },
      {
        name: "Chicken Korma",
        description: "Mild almond and yogurt chicken curry.",
        category: "Main Course",
      },
      {
        name: "Garden Salad",
        description: "Crisp greens, cucumber and lemon dressing.",
        category: "Starter",
      },
      {
        name: "Roshogolla",
        description: "Soft cottage-cheese dumplings in light sugar syrup.",
        category: "Dessert",
      },
    ],
  ],
  Corporate: [
    [
      {
        name: "Grilled Chicken Sandwich",
        description: "Herb-marinated chicken on multigrain bread with lettuce.",
        category: "Starter",
      },
      {
        name: "Garden Pasta Salad",
        description: "Penne with roasted vegetables and lemon vinaigrette.",
        category: "Salad",
      },
      {
        name: "Seasonal Fruit Juice",
        description: "Freshly pressed fruit juice served chilled.",
        category: "Beverage",
      },
      {
        name: "Fudgy Brownie",
        description: "Chocolate brownie squares with toasted walnut.",
        category: "Dessert",
      },
    ],
    [
      {
        name: "Chicken Biryani",
        description: "Fragrant basmati biryani with tender chicken and boiled egg.",
        category: "Main Course",
      },
      {
        name: "Raita & Salad",
        description: "Cucumber raita and a crisp garden salad.",
        category: "Side",
      },
      {
        name: "Vegetable Khichuri",
        description: "Comforting rice and lentil khichuri with seasonal vegetables.",
        category: "Main Course",
      },
      {
        name: "Assorted Pastry",
        description: "Mini cream and fruit pastries.",
        category: "Dessert",
      },
    ],
    [
      {
        name: "Grilled Fish Fillet",
        description: "Lemon butter fish served with herb sauce.",
        category: "Main Course",
      },
      {
        name: "Pasta Alfredo",
        description: "Creamy pasta with mushrooms and parmesan.",
        category: "Main Course",
      },
      {
        name: "Garlic Bread",
        description: "Toasted baguette brushed with garlic butter.",
        category: "Starter",
      },
      {
        name: "Fresh Fruit Cup",
        description: "Seasonal fruits with a honey-lime drizzle.",
        category: "Dessert",
      },
    ],
  ],
  Birthday: [
    [
      {
        name: "Chicken Kacchi",
        description: "Spiced chicken kacchi with saffron rice.",
        category: "Main Course",
      },
      {
        name: "Crispy French Fries",
        description: "Golden fries tossed with house seasoning.",
        category: "Snack",
      },
      {
        name: "Mini Burgers",
        description: "Slider burgers with cheese and lettuce.",
        category: "Snack",
      },
      {
        name: "Chocolate Cake Slice",
        description: "Moist chocolate cake with buttercream.",
        category: "Dessert",
      },
    ],
    [
      {
        name: "Birthday Biryani",
        description: "Aromatic chicken biryani with fried onions.",
        category: "Main Course",
      },
      {
        name: "Chicken Lollipop",
        description: "Crispy glazed chicken lollipops.",
        category: "Starter",
      },
      {
        name: "Creamy Pasta",
        description: "Fusilli in a tomato-cream sauce.",
        category: "Main Course",
      },
      {
        name: "Ice Cream Sundae",
        description: "Vanilla ice cream with warm chocolate sauce.",
        category: "Dessert",
      },
    ],
    [
      {
        name: "Kacchi Roll",
        description: "Flaky paratha roll filled with spiced mutton.",
        category: "Snack",
      },
      {
        name: "Vegetable Cutlet",
        description: "Crispy potato and vegetable cutlets.",
        category: "Starter",
      },
      {
        name: "Chicken Fried Rice",
        description: "Wok-tossed fried rice with vegetables.",
        category: "Main Course",
      },
      {
        name: "Cupcake Assortment",
        description: "Vanilla and red velvet mini cupcakes.",
        category: "Dessert",
      },
    ],
  ],
  Outdoor: [
    [
      {
        name: "Chicken Tikka",
        description: "Char-grilled yogurt-marinated chicken skewers.",
        category: "Grill",
      },
      {
        name: "Seekh Kebab",
        description: "Spiced minced beef kebabs grilled over charcoal.",
        category: "Grill",
      },
      {
        name: "Naan & Chutney",
        description: "Tandoori naan with cool mint chutney.",
        category: "Side",
      },
      {
        name: "Grilled Corn",
        description: "Butter-basted sweet corn on the cob.",
        category: "Side",
      },
    ],
    [
      {
        name: "BBQ Wings",
        description: "Smoky glazed chicken wings.",
        category: "Grill",
      },
      {
        name: "Beef Chapli Kebab",
        description: "Pan-grilled spiced beef patties.",
        category: "Grill",
      },
      {
        name: "Herb Rice",
        description: "Butter rice finished with parsley.",
        category: "Side",
      },
      {
        name: "Mint Lemonade",
        description: "Cold lemonade with fresh mint.",
        category: "Beverage",
      },
    ],
    [
      {
        name: "Outdoor Kacchi",
        description: "Traditional mutton kacchi cooked in a sealed pot.",
        category: "Main Course",
      },
      {
        name: "Borhani",
        description: "Chilled spiced yogurt drink.",
        category: "Beverage",
      },
      {
        name: "Chicken Roast",
        description: "Mughlai roast chicken with rich gravy.",
        category: "Main Course",
      },
      {
        name: "Jorda",
        description: "Sweet saffron rice with raisins and nuts.",
        category: "Dessert",
      },
    ],
  ],
  "Family Gathering": [
    [
      {
        name: "Plain Polao",
        description: "Fragrant ghee rice with whole spices.",
        category: "Main Course",
      },
      {
        name: "Chicken Curry",
        description: "Home-style chicken curry with potatoes.",
        category: "Main Course",
      },
      {
        name: "Aloo Bharta",
        description: "Spiced mashed potato with green chili.",
        category: "Side",
      },
      {
        name: "Tomato Chutney",
        description: "Sweet and tangy tomato relish.",
        category: "Side",
      },
    ],
    [
      {
        name: "Beef Bhuna",
        description: "Slow-cooked beef in rich onion gravy.",
        category: "Main Course",
      },
      {
        name: "Steamed Rice",
        description: "Fluffy steamed white rice.",
        category: "Main Course",
      },
      {
        name: "Dal Tadka",
        description: "Yellow lentils tempered with garlic and cumin.",
        category: "Main Course",
      },
      {
        name: "Roshogolla",
        description: "Soft cottage-cheese dumplings in syrup.",
        category: "Dessert",
      },
    ],
    [
      {
        name: "Morog Polao",
        description: "Chicken pilaf with ghee and green chili.",
        category: "Main Course",
      },
      {
        name: "Egg Curry",
        description: "Boiled eggs in spiced tomato gravy.",
        category: "Main Course",
      },
      {
        name: "Mixed Vegetable",
        description: "Stir-fried seasonal vegetables with mild spices.",
        category: "Side",
      },
      {
        name: "Firni",
        description: "Rose-scented rice pudding with nuts.",
        category: "Dessert",
      },
    ],
  ],
  "Marriage Anniversary": [
    [
      {
        name: "Kacchi Biryani",
        description: "Slow-cooked mutton kacchi with saffron basmati rice.",
        category: "Main Course",
      },
      {
        name: "Chicken Roast",
        description: "Tender roast chicken in a rich Mughlai gravy.",
        category: "Main Course",
      },
      {
        name: "Borhani",
        description: "Chilled spiced yogurt drink with mint.",
        category: "Beverage",
      },
      {
        name: "Shahi Firni",
        description: "Rose-scented rice pudding topped with pistachios.",
        category: "Dessert",
      },
    ],
    [
      {
        name: "Saffron Rice",
        description: "Basmati rice tossed with saffron, fried onion and ghee.",
        category: "Main Course",
      },
      {
        name: "Chicken Korma",
        description: "Mild almond and yogurt chicken curry.",
        category: "Main Course",
      },
      {
        name: "Garden Salad",
        description: "Crisp greens, cucumber and lemon dressing.",
        category: "Starter",
      },
      {
        name: "Jorda",
        description: "Sweet saffron rice with raisins and nuts.",
        category: "Dessert",
      },
    ],
    [
      {
        name: "Morog Polao",
        description: "Fragrant chicken pilaf with ghee and green chili.",
        category: "Main Course",
      },
      {
        name: "Beef Bhuna",
        description: "Slow-braised beef in a caramelized onion gravy.",
        category: "Main Course",
      },
      {
        name: "Begun Bhorta",
        description: "Smoky mashed eggplant with mustard oil.",
        category: "Side",
      },
      {
        name: "Mishti Doi",
        description: "Caramelized sweet yogurt served chilled.",
        category: "Dessert",
      },
    ],
  ],
};

function withDishImage(item: SeedMenuItem): SeedMenuItemWithImage {
  const image = DISH_IMAGES[item.name];
  if (!image) {
    throw new Error(`No menu photo configured for "${item.name}"`);
  }
  return { ...item, image };
}

const definitions: SeedDefinition[] = [
  // Wedding (12)
  {
    name: "Royal Kacchi Wedding Feast",
    description: "Signature mutton kacchi, borhani and shahi firni for a grand wedding dastarkhwan.",
    category: "Wedding",
    pricePerPerson: 950,
    minGuests: 100,
  },
  {
    name: "Golden Turmeric Wedding Menu",
    description: "Fragrant morog polao, slow-braised beef bhuna and sweet mishti doi.",
    category: "Wedding",
    pricePerPerson: 880,
    minGuests: 80,
  },
  {
    name: "Saffron Biryani Celebration",
    description: "Saffron rice, mild chicken korma and soft roshogolla for an elegant reception.",
    category: "Wedding",
    pricePerPerson: 820,
    minGuests: 60,
  },
  {
    name: "Grand Mezban Wedding Spread",
    description: "Traditional mezban-style beef, aromatic rice and chutneys for a full house.",
    category: "Wedding",
    pricePerPerson: 1000,
    minGuests: 100,
  },
  {
    name: "Classic Bengali Wedding Feast",
    description: "Comforting polao, chicken roast and borhani rooted in Bengali wedding tradition.",
    category: "Wedding",
    pricePerPerson: 740,
    minGuests: 50,
  },
  {
    name: "Mughlai Wedding Dastarkhwan",
    description: "Rich Mughlai gravies, fragrant rice and warm desserts for a regal celebration.",
    category: "Wedding",
    pricePerPerson: 920,
    minGuests: 70,
  },
  {
    name: "Coastal Wedding Seafood Platter",
    description: "Fresh fish, prawn and rice selections inspired by coastal wedding feasts.",
    category: "Wedding",
    pricePerPerson: 960,
    minGuests: 60,
  },
  {
    name: "Garden Vows Wedding Buffet",
    description: "A relaxed open-air buffet with grilled favourites and seasonal sides.",
    category: "Wedding",
    pricePerPerson: 780,
    minGuests: 40,
  },
  {
    name: "Royal Roast & Polao Menu",
    description: "Butter-soft polao paired with classic chicken roast and rich gravy.",
    category: "Wedding",
    pricePerPerson: 850,
    minGuests: 80,
  },
  {
    name: "Seasonal Wedding Thali",
    description: "A balanced wedding thali with rice, fish, vegetables and a sweet finish.",
    category: "Wedding",
    pricePerPerson: 650,
    minGuests: 40,
  },
  {
    name: "Midnight Wedding Snack Counter",
    description: "Late-night rolls, kebabs and tea for guests celebrating past midnight.",
    category: "Wedding",
    pricePerPerson: 550,
    minGuests: 30,
  },
  {
    name: "Heritage Dhaka Wedding Banquet",
    description: "Old-Dhaka style kacchi, borhani and jorda for a heritage wedding banquet.",
    category: "Wedding",
    pricePerPerson: 990,
    minGuests: 100,
  },

  // Corporate (12)
  {
    name: "Executive Boardroom Lunch",
    description: "Neatly plated sandwiches, salads and dessert for productive boardroom sessions.",
    category: "Corporate",
    pricePerPerson: 650,
    minGuests: 15,
  },
  {
    name: "Corporate Conference Buffet",
    description: "Biryani, raita and dessert served buffet-style for busy conference days.",
    category: "Corporate",
    pricePerPerson: 720,
    minGuests: 40,
  },
  {
    name: "Office Friday Biryani Box",
    description: "Individual chicken biryani boxes with raita and salad for the whole floor.",
    category: "Corporate",
    pricePerPerson: 580,
    minGuests: 25,
  },
  {
    name: "Annual General Meeting Menu",
    description: "Elegant set menu with grilled mains, sides and fresh fruit to impress stakeholders.",
    category: "Corporate",
    pricePerPerson: 760,
    minGuests: 50,
  },
  {
    name: "Startup Launch Cocktail Bites",
    description: "Bite-sized snacks and refreshing drinks for product launches and networking.",
    category: "Corporate",
    pricePerPerson: 620,
    minGuests: 20,
  },
  {
    name: "Business Dinner Set Menu",
    description: "Refined plated dinner with fish, pasta and a sweet finale for client meetings.",
    category: "Corporate",
    pricePerPerson: 880,
    minGuests: 15,
  },
  {
    name: "Training Day Tea & Snack Box",
    description: "Fresh sandwiches, pastries and tea for full-day training workshops.",
    category: "Corporate",
    pricePerPerson: 500,
    minGuests: 15,
  },
  {
    name: "Corporate Iftar Gathering",
    description: "Traditional iftar favourites including khichuri, kebabs and sweets.",
    category: "Corporate",
    pricePerPerson: 700,
    minGuests: 40,
  },
  {
    name: "Product Launch Canape Table",
    description: "Compact canapés, fruit cups and mocktails styled for standing reception tables.",
    category: "Corporate",
    pricePerPerson: 740,
    minGuests: 30,
  },
  {
    name: "Executive Grilled Platter",
    description: "Assorted grilled chicken, fish and vegetables with herb rice.",
    category: "Corporate",
    pricePerPerson: 860,
    minGuests: 20,
  },
  {
    name: "Team Retreat Lunch",
    description: "Easy-sharing lunch spread built for relaxed offsite team retreats.",
    category: "Corporate",
    pricePerPerson: 680,
    minGuests: 30,
  },
  {
    name: "Corporate Award Night Dinner",
    description: "A celebratory plated dinner to mark awards and company milestones.",
    category: "Corporate",
    pricePerPerson: 900,
    minGuests: 60,
  },

  // Birthday (12)
  {
    name: "Classic Birthday Kacchi",
    description: "Fragrant chicken kacchi with snacks and cake for a memorable birthday party.",
    category: "Birthday",
    pricePerPerson: 680,
    minGuests: 30,
  },
  {
    name: "Kids Birthday Party Menu",
    description: "Crowd-pleasing sliders, fries and ice cream made for little guests.",
    category: "Birthday",
    pricePerPerson: 520,
    minGuests: 20,
  },
  {
    name: "Chocolate & Cream Celebration Buffet",
    description: "Biryani, creamy pasta and chocolate desserts for a sweet celebration.",
    category: "Birthday",
    pricePerPerson: 600,
    minGuests: 25,
  },
  {
    name: "Family Birthday Biryani",
    description: "Home-style birthday biryani with kebabs and a warm dessert.",
    category: "Birthday",
    pricePerPerson: 560,
    minGuests: 20,
  },
  {
    name: "Golden Jubilee Birthday Feast",
    description: "A generous multi-course banquet to celebrate a milestone birthday.",
    category: "Birthday",
    pricePerPerson: 850,
    minGuests: 50,
  },
  {
    name: "Outdoor Birthday BBQ",
    description: "Smoky kebabs, grilled corn and naan for a lively backyard birthday.",
    category: "Birthday",
    pricePerPerson: 720,
    minGuests: 40,
  },
  {
    name: "Pastel Garden Birthday Tea",
    description: "Small bites, cupcakes and tea for a gentle afternoon garden party.",
    category: "Birthday",
    pricePerPerson: 510,
    minGuests: 15,
  },
  {
    name: "Milestone Birthday Banquet",
    description: "A grand spread with kacchi, roast chicken and jorda for family and friends.",
    category: "Birthday",
    pricePerPerson: 820,
    minGuests: 60,
  },
  {
    name: "Sweet Sixteen Snack Bar",
    description: "Rolls, cutlets, fries and mocktails curated for a teen celebration.",
    category: "Birthday",
    pricePerPerson: 540,
    minGuests: 20,
  },
  {
    name: "Surprise Birthday Dinner",
    description: "Plated dinner favourites and a dessert table for an intimate surprise party.",
    category: "Birthday",
    pricePerPerson: 750,
    minGuests: 20,
  },
  {
    name: "Traditional Birthday Polao",
    description: "Chicken curry, polao and chutney for a homely birthday gathering.",
    category: "Birthday",
    pricePerPerson: 630,
    minGuests: 30,
  },
  {
    name: "Rooftop Birthday Cocktail",
    description: "Evening snack platters, mocktails and mini desserts under the stars.",
    category: "Birthday",
    pricePerPerson: 690,
    minGuests: 25,
  },

  // Outdoor (12)
  {
    name: "Garden BBQ Grill Night",
    description: "Chicken tikka, seekh kebab and naan grilled fresh in the garden.",
    category: "Outdoor",
    pricePerPerson: 700,
    minGuests: 40,
  },
  {
    name: "Lakeside Picnic Basket Menu",
    description: "Portable sandwiches, fruit cups and lemonade packed for lakeside picnics.",
    category: "Outdoor",
    pricePerPerson: 560,
    minGuests: 20,
  },
  {
    name: "Cholonto Outdoor Kacchi Station",
    description: "A live outdoor kacchi station serving traditional mutton kacchi and borhani.",
    category: "Outdoor",
    pricePerPerson: 780,
    minGuests: 50,
  },
  {
    name: "Rooftop Saffron Grill",
    description: "Smoky glazed wings, herb rice and mint lemonade served rooftop-style.",
    category: "Outdoor",
    pricePerPerson: 820,
    minGuests: 40,
  },
  {
    name: "Farmhouse Mezban Outdoor",
    description: "A full farmhouse mezban spread with beef, rice and chutneys over open fire.",
    category: "Outdoor",
    pricePerPerson: 900,
    minGuests: 100,
  },
  {
    name: "Beachside Seafood BBQ",
    description: "Fresh grilled fish and kebabs with rice for a breezy evening by the water.",
    category: "Outdoor",
    pricePerPerson: 880,
    minGuests: 60,
  },
  {
    name: "Monsoon Outdoor Snack Counter",
    description: "Warm snacks, rolls and tea to enjoy through a rainy outdoor gathering.",
    category: "Outdoor",
    pricePerPerson: 550,
    minGuests: 25,
  },
  {
    name: "Sunset Terrace Dinner",
    description: "A plated sunset dinner with grilled mains, salads and dessert.",
    category: "Outdoor",
    pricePerPerson: 760,
    minGuests: 30,
  },
  {
    name: "Campus Outdoor Biryani Stall",
    description: "Quick-serve chicken biryani cups for outdoor campus events and festivals.",
    category: "Outdoor",
    pricePerPerson: 520,
    minGuests: 30,
  },
  {
    name: "Riverside Family BBQ",
    description: "Family-friendly kebab platters, grilled corn and rice by the river.",
    category: "Outdoor",
    pricePerPerson: 650,
    minGuests: 40,
  },
  {
    name: "Forest Picnic Sandwich Platter",
    description: "Fresh sandwich platters, cutlets and juice for a light outdoor picnic.",
    category: "Outdoor",
    pricePerPerson: 500,
    minGuests: 15,
  },
  {
    name: "Garden Party Dessert & Tea",
    description: "Cupcakes, pastries and tea for a relaxed afternoon in the garden.",
    category: "Outdoor",
    pricePerPerson: 580,
    minGuests: 20,
  },

  // Family Gathering (12)
  {
    name: "Sunday Family Polao Feast",
    description: "Ghee polao, chicken curry and tomato chutney for a classic Sunday lunch.",
    category: "Family Gathering",
    pricePerPerson: 600,
    minGuests: 25,
  },
  {
    name: "Eid Family Grand Spread",
    description: "Beef bhuna, fragrant rice, dal and sweets for a festive family Eid table.",
    category: "Family Gathering",
    pricePerPerson: 800,
    minGuests: 60,
  },
  {
    name: "Pitha & Bharta Winter Gathering",
    description: "Seasonal pitha, bharta and warm family favourites for winter afternoons.",
    category: "Family Gathering",
    pricePerPerson: 540,
    minGuests: 20,
  },
  {
    name: "Reunion Family Dastarkhwan",
    description: "A generous family spread with kacchi-style rice, curries and firni.",
    category: "Family Gathering",
    pricePerPerson: 720,
    minGuests: 40,
  },
  {
    name: "Homestyle Bengali Thali",
    description: "Rice, dal, fish curry and vegetables served as a comforting Bengali thali.",
    category: "Family Gathering",
    pricePerPerson: 560,
    minGuests: 20,
  },
  {
    name: "Pohela Boishakh Family Feast",
    description: "Festive rice, fish, bhortas and sweets to welcome the Bengali new year.",
    category: "Family Gathering",
    pricePerPerson: 680,
    minGuests: 50,
  },
  {
    name: "Iftar Family Platter",
    description: "Dates, kebabs, khichuri and sweets arranged for a family iftar.",
    category: "Family Gathering",
    pricePerPerson: 640,
    minGuests: 30,
  },
  {
    name: "Rice & Fish Family Lunch",
    description: "Steamed rice with fresh fish curry and simple home-style sides.",
    category: "Family Gathering",
    pricePerPerson: 520,
    minGuests: 15,
  },
  {
    name: "Mezban Family Sharing Table",
    description: "A sharing-style mezban beef spread with rice and chutneys for all ages.",
    category: "Family Gathering",
    pricePerPerson: 760,
    minGuests: 50,
  },
  {
    name: "Weekend Family Biryani",
    description: "Aromatic chicken biryani with raita and salad for a relaxed family weekend.",
    category: "Family Gathering",
    pricePerPerson: 580,
    minGuests: 20,
  },
  {
    name: "Aqiqah Family Gathering",
    description: "Traditional family feast with polao, curry and sweets for a joyful occasion.",
    category: "Family Gathering",
    pricePerPerson: 700,
    minGuests: 40,
  },
  {
    name: "Cousins' Get-Together Buffet",
    description: "Morog polao, egg curry and firni for a lively cousins' reunion.",
    category: "Family Gathering",
    pricePerPerson: 620,
    minGuests: 30,
  },

  // Marriage Anniversary (10)
  {
    name: "Silver Anniversary Dinner",
    description: "A candlelit silver-jubilee spread of kacchi, roast chicken, borhani and shahi firni.",
    category: "Marriage Anniversary",
    pricePerPerson: 780,
    minGuests: 30,
  },
  {
    name: "Golden Jubilee Anniversary Feast",
    description: "A grand golden-jubilee banquet with saffron rice, chicken korma, salad and jorda.",
    category: "Marriage Anniversary",
    pricePerPerson: 920,
    minGuests: 60,
  },
  {
    name: "Romantic Candlelight Anniversary Menu",
    description: "An intimate anniversary dinner of morog polao, beef bhuna and sweet mishti doi.",
    category: "Marriage Anniversary",
    pricePerPerson: 680,
    minGuests: 20,
  },
  {
    name: "Rose & Saffron Anniversary Banquet",
    description: "A fragrant celebration menu with kacchi biryani, chicken roast, borhani and firni.",
    category: "Marriage Anniversary",
    pricePerPerson: 860,
    minGuests: 50,
  },
  {
    name: "Ruby Anniversary Family Spread",
    description: "A warm ruby-jubilee family meal of morog polao, beef bhuna, begun bhorta and misti doi.",
    category: "Marriage Anniversary",
    pricePerPerson: 740,
    minGuests: 40,
  },
  {
    name: "Pearl Anniversary Garden Dinner",
    description: "A gentle anniversary dinner with saffron rice, chicken korma, garden salad and jorda.",
    category: "Marriage Anniversary",
    pricePerPerson: 700,
    minGuests: 25,
  },
  {
    name: "Diamond Anniversary Grand Buffet",
    description: "A diamond-jubilee buffet featuring kacchi biryani, roast chicken, borhani and shahi firni.",
    category: "Marriage Anniversary",
    pricePerPerson: 980,
    minGuests: 80,
  },
  {
    name: "Intimate Anniversary Polao Dinner",
    description: "A cozy two-course anniversary dinner of morog polao, begun bhorta and misti doi.",
    category: "Marriage Anniversary",
    pricePerPerson: 620,
    minGuests: 15,
  },
  {
    name: "Emerald Anniversary Celebration Menu",
    description: "A lively emerald-jubilee menu with saffron rice, chicken korma, garden salad and jorda.",
    category: "Marriage Anniversary",
    pricePerPerson: 820,
    minGuests: 45,
  },
  {
    name: "Sweet Memory Anniversary Brunch",
    description: "A relaxed anniversary brunch with kacchi, borhani, salad and sweet shahi firni.",
    category: "Marriage Anniversary",
    pricePerPerson: 580,
    minGuests: 20,
  },
];

const allPoolImages = Object.values(PACKAGE_IMAGES).flat();
if (allPoolImages.length !== 70) {
  throw new Error(`Expected 70 unique package images, got ${allPoolImages.length}`);
}
if (new Set(allPoolImages).size !== allPoolImages.length) {
  throw new Error("Package image URLs must be unique across all categories");
}

const categoryCounts: Record<string, number> = Object.fromEntries(
  Object.keys(PACKAGE_IMAGES).map((category) => [category, 0])
);

const bullets = definitions.map((definition, index) => {
  if (definition.pricePerPerson < 500 || definition.pricePerPerson > 1000) {
    throw new Error(`Price out of range for "${definition.name}"`);
  }
  if (definition.minGuests < 15 || definition.minGuests > 100) {
    throw new Error(`Min guests out of range for "${definition.name}"`);
  }

  const position = categoryCounts[definition.category]++;
  const image = PACKAGE_IMAGES[definition.category][position];
  if (!image) {
    throw new Error(`No unique image available for "${definition.name}"`);
  }

  const menuVariations = MENUS[definition.category];
  const menuItems = menuVariations[index % menuVariations.length].map(withDishImage);

  const validated = createPackageSchema.parse({
    ...definition,
    image,
    isMostRequested: index % 6 === 0,
    isAvailable: true,
    menuItems,
  });

  return validated;
});

if (bullets.length !== 70) {
  throw new Error(`Expected 70 packages, got ${bullets.length}`);
}
if (new Set(bullets.map((pkg) => pkg.name)).size !== bullets.length) {
  throw new Error("Seed package names must be unique");
}
if (new Set(bullets.map((pkg) => pkg.image)).size !== bullets.length) {
  throw new Error("Seed package images must be unique");
}

async function seedPackages(): Promise<void> {
  const onlyCategory = process.argv.slice(2).find((arg) => !arg.startsWith("--"));
  const packagesToSeed = onlyCategory
    ? bullets.filter((pkg) => pkg.category === onlyCategory)
    : bullets;
  if (packagesToSeed.length === 0) {
    throw new Error(`No seed packages match category "${onlyCategory}"`);
  }

  await connectDB();
  const collection = getDB().collection<PackageDocument>("packages");
  const now = new Date();

  const operations = packagesToSeed.map((pkg) => ({
    updateOne: {
      filter: { name: pkg.name },
      update: {
        $set: {
          image: pkg.image,
          name: pkg.name,
          description: pkg.description,
          category: pkg.category,
          pricePerPerson: pkg.pricePerPerson,
          minGuests: pkg.minGuests,
          isMostRequested: pkg.isMostRequested,
          isAvailable: pkg.isAvailable,
          isDeleted: false,
          menuItems: pkg.menuItems,
          updatedAt: now,
        },
        $setOnInsert: {
          createdAt: now,
        },
      },
      upsert: true,
    },
  }));

  const result = await collection.bulkWrite(operations, { ordered: false });
  const seededCount = await collection.countDocuments({
    name: { $in: packagesToSeed.map((pkg) => pkg.name) },
  });

  console.log(
    `[seed] upserted=${result.upsertedCount} modified=${result.modifiedCount} matched=${result.matchedCount}`
  );
  console.log(
    `[seed] ${seededCount} catering packages${onlyCategory ? ` in "${onlyCategory}"` : ""} are stored in "packages"`
  );

  await closeDB();
}

seedPackages().catch(async (error) => {
  console.error("[seed] Failed to seed packages:", error);
  await closeDB();
  process.exit(1);
});
