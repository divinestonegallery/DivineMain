from app.products.models import WishlistItem
from app.products.repositories.product_repository import ProductRepository
from app.products.serializers.customer import ProductCardSerializer
from framework.core.base_apiviews import AuthenticatedAPIView
from framework.core.responses import ErrorResponse, SuccessResponse
from framework.utils import get_response


class WishlistListView(AuthenticatedAPIView):
    serializer_class = ProductCardSerializer

    def get(self, request):
        products = ProductRepository.public_products().filter(
            wishlist_items__customer=request.user,
        ).order_by('-wishlist_items__created_at', '-wishlist_items__id')
        return get_response(SuccessResponse(data=ProductCardSerializer(products, many=True).data))


class WishlistItemView(AuthenticatedAPIView):
    serializer_class = ProductCardSerializer

    def post(self, request, slug):
        product = ProductRepository.public_products().filter(slug=slug).first()
        if product is None:
            return get_response(ErrorResponse(message='Product not found.', status_code=404))

        _, created = WishlistItem.objects.get_or_create(customer=request.user, product=product)
        return get_response(SuccessResponse(
            data=ProductCardSerializer(product).data,
            status_code=201 if created else 200,
        ))

    def delete(self, request, slug):
        WishlistItem.objects.filter(customer=request.user, product__slug=slug).delete()
        return get_response(SuccessResponse())

