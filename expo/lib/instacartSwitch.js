// Whether the "Order with Instacart" button is shown on the grocery list.
//
// It stays false until Instacart has given Zown an API key and createInstacartLink is deployed with it. With no key the function answers
// "not set up", so every tap would end in an error message. To switch it on: set the key, deploy the function, change this to true, and
// ship the update.
export const INSTACART_ORDERING_ON = false;
