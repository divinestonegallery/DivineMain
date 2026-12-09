from django.urls import path

from app.products.views.wishlist_views import WishlistItemView, WishlistListView

urlpatterns = [
    path('', WishlistListView.as_view(), name='wishlist-list'),
    path('/<slug:slug>', WishlistItemView.as_view(), name='wishlist-item'),
]
