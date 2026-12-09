from django.test import override_settings
from rest_framework.test import APITestCase

from app.accounts.models import User
from app.products.enums import ProductStatus
from app.products.models import Category, Material, Product, WishlistItem


@override_settings(ROOT_URLCONF='divine_main.urls_consumer')
class WishlistTests(APITestCase):
    list_url = '/api/v1/wishlist'
    item_url = '/api/v1/wishlist/marble-moorti'

    def setUp(self):
        self.customer = User.objects.create(email='customer@example.com')
        self.other_customer = User.objects.create(email='other@example.com')
        self.product = Product.objects.create(
            name='Marble Moorti',
            slug='marble-moorti',
            category=Category.objects.create(name='Moortis', slug='moortis'),
            material=Material.objects.create(name='Marble', slug='marble'),
            status=ProductStatus.ACTIVE.value,
        )

    def test_authentication_required(self):
        responses = [
            self.client.get(self.list_url),
            self.client.post(self.item_url),
            self.client.delete(self.item_url),
        ]
        for response in responses:
            self.assertEqual(response.status_code, 401)

    def test_add_list_and_remove_are_customer_scoped(self):
        self.client.force_authenticate(self.customer)
        response = self.client.post(
            self.item_url, {'customer': self.other_customer.pk}, format='json',
        )
        self.assertEqual(response.status_code, 201)
        self.assertEqual(self.client.post(self.item_url).status_code, 200)
        self.assertEqual(WishlistItem.objects.get().customer, self.customer)
        self.assertEqual(
            [item['slug'] for item in self.client.get(self.list_url).json()['data']],
            [self.product.slug],
        )

        self.client.force_authenticate(self.other_customer)
        self.assertEqual(self.client.get(self.list_url).json()['data'], [])
        self.assertEqual(self.client.delete(self.item_url).status_code, 200)
        self.assertTrue(WishlistItem.objects.filter(customer=self.customer).exists())
        self.assertEqual(self.client.post(self.item_url).status_code, 201)

        self.client.force_authenticate(self.customer)
        self.assertEqual(len(self.client.get(self.list_url).json()['data']), 1)
        self.assertEqual(self.client.delete(self.item_url).status_code, 200)
        self.assertEqual(self.client.delete(self.item_url).status_code, 200)
        self.assertEqual(self.client.get(self.list_url).json()['data'], [])
        self.assertEqual(WishlistItem.objects.get().customer, self.other_customer)

    def test_unpublished_products_are_hidden_and_can_be_removed(self):
        WishlistItem.objects.create(customer=self.customer, product=self.product)
        self.product.status = ProductStatus.ARCHIVED.value
        self.product.save(update_fields=['status'])
        self.client.force_authenticate(self.customer)

        self.assertEqual(self.client.get(self.list_url).json()['data'], [])
        self.assertEqual(self.client.post(self.item_url).status_code, 404)
        self.assertEqual(self.client.delete(self.item_url).status_code, 200)
        self.assertFalse(WishlistItem.objects.exists())
