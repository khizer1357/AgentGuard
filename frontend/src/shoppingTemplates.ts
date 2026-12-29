import type { BrowserTemplate } from './browserTemplates'
import type { BrowserStep } from './api'

export const shopUrl = 'https://www.automationexercise.com/products'
const search: BrowserStep[] = [
  { action: 'fill', selector: '#search_product', value: 'Blue Top' },
  { action: 'click', selector: '#submit_search' },
  { action: 'check_text', value: 'Blue Top' }
]
const cart: BrowserStep[] = [
  { action: 'click', selector: '.productinfo .add-to-cart[data-product-id="1"]' },
  { action: 'click', selector: '#cartModal a[href="/view_cart"]' },
  { action: 'check_text', value: 'Blue Top' }
]
export const shoppingTemplates: (BrowserTemplate & { goal: string })[] = [
  { id:'shop-search', name:'Shop · Product search', url:shopUrl, steps:search,
    description:'Search Automation Exercise. To try another product, change both the query and expected name.',
    goal:'Search for Blue Top using the search button and verify Blue Top in the results.' },
  { id:'shop-cart', name:'Shop · Add to cart', url:shopUrl, steps:cart,
    description:'Add Blue Top, open the cart and verify the item. Each run starts with a fresh cart.',
    goal:'Click Add Blue Top to cart, click View Cart and verify Blue Top in the cart.' },
  { id:'shop-remove', name:'Shop · Remove from cart', url:shopUrl,
    description:'Add Blue Top, verify it in the cart, remove it and check the empty cart message.',
    steps:[...cart, {action:'click', selector:'#product-1 .cart_quantity_delete'},
      {action:'check_text', value:'Cart is empty!'}],
    goal:'Add Blue Top to cart, click View Cart, verify Blue Top, remove Blue Top, then verify the exact text Cart is empty!' }
]
