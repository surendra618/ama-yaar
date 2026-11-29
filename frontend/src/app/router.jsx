import { createBrowserRouter, Navigate } from 'react-router-dom';
import MainLayout from '../layouts/MainLayout';
import AuthLayout from '../layouts/AuthLayout';

import HomePage from '../features/home/pages/HomePage';
import ProductListPage from '../features/products/pages/ProductListPage';
import ProductDetailsPage from '../features/productDetails/pages/ProductDetailsPage';
import CartPage from '../features/cart/pages/CartPage';
import CheckoutPage from '../features/checkout/pages/CheckoutPage';
import AccountLayout, { AccountIndex } from '../features/account/pages/AccountLayout';
import ProfilePage from '../features/account/pages/ProfilePage';
import AddressesPage from '../features/account/pages/AddressesPage';
import MyOrdersPage from '../features/orders/pages/MyOrdersPage';
import OrderDetailsPage from '../features/orders/pages/OrderDetailsPage';
import WishlistPage from '../features/wishlist/pages/WishlistPage';
import CouponsPage from '../features/coupons/pages/CouponsPage';
import NotificationsPage from '../features/notifications/pages/NotificationsPage';
import ReturnRequestPage from '../features/returns/pages/ReturnRequestPage';
import LoginPage from '../features/auth/pages/LoginPage';
import RegisterPage from '../features/auth/pages/RegisterPage';
import ForgotPasswordPage from '../features/auth/pages/ForgotPasswordPage';
import ResetPasswordPage from '../features/auth/pages/ResetPasswordPage';
import TermsPage from '../features/legal/pages/TermsPage';
import PrivacyPolicyPage from '../features/legal/pages/PrivacyPolicyPage';
import AboutPage from '../pages/AboutPage';
import ContactPage from '../pages/ContactPage';
import CareersPage from '../pages/CareersPage';
import BlogPage from '../pages/BlogPage';
import TrackOrderPage from '../features/orders/pages/TrackOrderPage';
import CreatorLandingPage from '../features/creators/pages/CreatorLandingPage';
import CreatorApplicationPage from '../features/creators/pages/CreatorApplicationPage';
import CreatorDashboardPage from '../features/creators/pages/CreatorDashboardPage';
import CreatorLoginPage from '../features/creators/pages/CreatorLoginPage';

export const router = createBrowserRouter([
  {
    element: <MainLayout />,
    children: [
      { path: '/', element: <HomePage /> },
      { path: '/products', element: <ProductListPage /> },
      { path: '/products/:slug', element: <ProductDetailsPage /> },
      { path: '/cart', element: <CartPage /> },
      { path: '/checkout', element: <CheckoutPage /> },
      { path: '/orders/:id', element: <OrderDetailsPage /> },
      { path: '/track', element: <TrackOrderPage /> },
      { path: '/track-order', element: <TrackOrderPage /> },
      { path: '/terms', element: <TermsPage /> },
      { path: '/privacy-policy', element: <PrivacyPolicyPage /> },
      { path: '/about', element: <AboutPage /> },
      { path: '/contact', element: <ContactPage /> },
      { path: '/customer-support', element: <ContactPage /> },
      { path: '/support', element: <ContactPage /> },
      { path: '/help', element: <ContactPage /> },
      { path: '/careers', element: <CareersPage /> },
      { path: '/blog', element: <BlogPage /> },
      { path: '/blogs', element: <BlogPage /> },
      { path: '/stories', element: <BlogPage /> },

      // Creator & Affiliate Program Routes
      { path: '/pages/creators', element: <CreatorLandingPage /> },
      { path: '/creators', element: <CreatorLandingPage /> },
      { path: '/creator/dashboard', element: <CreatorDashboardPage /> },
      { path: '/creator/login', element: <CreatorLoginPage /> },
      { path: '/creator-login', element: <CreatorLoginPage /> },
      { path: '/pages/creator-login', element: <CreatorLoginPage /> },

      // Redirects for direct navigation or old URLs
      { path: '/orders', element: <Navigate to="/account/orders" replace /> },
      { path: '/wishlist', element: <Navigate to="/account/wishlist" replace /> },
      { path: '/coupons', element: <Navigate to="/account/coupons" replace /> },
      { path: '/notifications', element: <Navigate to="/account/notifications" replace /> },
      { path: '/returns', element: <Navigate to="/account/returns" replace /> },

      {
        path: '/account',
        element: <AccountLayout />,
        children: [
          { index: true, element: <AccountIndex /> },
          { path: 'profile', element: <ProfilePage /> },
          { path: 'addresses', element: <AddressesPage /> },
          { path: 'orders', element: <MyOrdersPage /> },
          { path: 'wishlist', element: <WishlistPage /> },
          { path: 'coupons', element: <CouponsPage /> },
          { path: 'notifications', element: <NotificationsPage /> },
          { path: 'returns', element: <ReturnRequestPage /> },
        ],
      },
    ],
  },
  {
    path: '/pages/creator-application',
    element: <CreatorApplicationPage />,
  },
  {
    element: <AuthLayout />,
    children: [
      { path: '/login', element: <LoginPage /> },
      { path: '/register', element: <RegisterPage /> },
      { path: '/forgot-password', element: <ForgotPasswordPage /> },
      { path: '/reset-password', element: <ResetPasswordPage /> },
    ],
  },
]);

