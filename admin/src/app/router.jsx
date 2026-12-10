  import { createBrowserRouter } from 'react-router-dom';
import DashboardLayout from '../layouts/DashboardLayout';
import AuthLayout from '../layouts/AuthLayout';

import AdminLoginPage from '../features/auth/pages/AdminLoginPage';
import DashboardPage from '../features/dashboard/pages/DashboardPage';
import UsersListPage from '../features/users/pages/UsersListPage';
import CustomersListPage from '../features/users/pages/CustomersListPage';
import TeamAdminsPage from '../features/users/pages/TeamAdminsPage';
import TeamSettingsPage from '../features/settings/pages/TeamSettingsPage';
import UserDetailsPage from '../features/users/pages/UserDetailsPage';
import ProductsListPage from '../features/products/pages/ProductsListPage';
import ProductFormPage from '../features/products/pages/ProductFormPage';
import CategoriesListPage from '../features/categories/pages/CategoriesListPage';
import CategoryFormPage from '../features/categories/pages/CategoryFormPage';
import OrdersListPage from '../features/orders/pages/OrdersListPage';
import OrderDetailsPage from '../features/orders/pages/OrderDetailsPage';
import ShiprocketDashboardPage from '../features/shiprocket/pages/ShiprocketDashboardPage';
import CouponsListPage from '../features/coupons/pages/CouponsListPage';
import CouponFormPage from '../features/coupons/pages/CouponFormPage';
import OffersManagerPage from '../features/offers/pages/OffersManagerPage';
import BannersListPage from '../features/banners/pages/BannersListPage';
import BannerFormPage from '../features/banners/pages/BannerFormPage';
import PaymentsListPage from '../features/payments/pages/PaymentsListPage';
import ReturnsListPage from '../features/returns/pages/ReturnsListPage';
import ReturnDetailsPage from '../features/returns/pages/ReturnDetailsPage';
import ReportsPage from '../features/reports/pages/ReportsPage';
import ReelsListPage from '../features/reels/pages/ReelsListPage';
import EditorialLooksListPage from '../features/editorialLooks/pages/EditorialLooksListPage';
import BlogsListPage from '../features/blogs/pages/BlogsListPage';
import ContactMessagesPage from '../features/contacts/pages/ContactMessagesPage';
import CardSlidersListPage from '../features/cardSliders/pages/CardSlidersListPage';
import CardSliderFormPage from '../features/cardSliders/pages/CardSliderFormPage';
import DeliverySettingsPage from '../features/settings/pages/DeliverySettingsPage';
import NotificationSettingsPage from '../features/settings/pages/NotificationSettingsPage';
import CreatorsListPage from '../features/creators/pages/CreatorsListPage';
import HomepageShowcasePage from '../features/homepageShowcase/pages/HomepageShowcasePage';
import ReviewsListPage from '../features/reviews/pages/ReviewsListPage';
import ActivityNotificationsPage from '../features/activity/pages/ActivityNotificationsPage';

export const router = createBrowserRouter([
  {
    element: <DashboardLayout />,
    children: [
      { path: '/', element: <DashboardPage /> },
      { path: '/activity', element: <ActivityNotificationsPage /> },
      { path: '/notifications', element: <ActivityNotificationsPage /> },
      { path: '/settings/team', element: <TeamSettingsPage /> },
      { path: '/team', element: <TeamSettingsPage /> },
      { path: '/customers', element: <CustomersListPage /> },
      { path: '/users', element: <CustomersListPage /> },
      { path: '/users/:id', element: <UserDetailsPage /> },
      { path: '/products', element: <ProductsListPage /> },
      { path: '/products/new', element: <ProductFormPage /> },
      { path: '/products/:id/edit', element: <ProductFormPage /> },
      { path: '/reviews', element: <ReviewsListPage /> },
      { path: '/categories', element: <CategoriesListPage /> },
      { path: '/categories/new', element: <CategoryFormPage /> },
      { path: '/categories/:id/edit', element: <CategoryFormPage /> },
      { path: '/orders', element: <OrdersListPage /> },
      { path: '/orders/:id', element: <OrderDetailsPage /> },
      { path: '/shiprocket', element: <ShiprocketDashboardPage /> },
      { path: '/coupons', element: <CouponsListPage /> },
      { path: '/coupons/new', element: <CouponFormPage /> },
      { path: '/coupons/:id/edit', element: <CouponFormPage /> },
      { path: '/offers', element: <OffersManagerPage /> },
      { path: '/banners', element: <BannersListPage /> },
      { path: '/banners/new', element: <BannerFormPage /> },
      { path: '/banners/:id/edit', element: <BannerFormPage /> },
      { path: '/card-sliders', element: <CardSlidersListPage /> },
      { path: '/card-sliders/new', element: <CardSliderFormPage /> },
      { path: '/card-sliders/:id/edit', element: <CardSliderFormPage /> },
      { path: '/homepage-showcase', element: <HomepageShowcasePage /> },
      { path: '/workout-gear', element: <HomepageShowcasePage /> },
      { path: '/editorial-banner', element: <HomepageShowcasePage /> },
      { path: '/happy-customers', element: <HomepageShowcasePage /> },
      { path: '/reels', element: <ReelsListPage /> },
      { path: '/editorial-looks', element: <EditorialLooksListPage /> },
      { path: '/blogs', element: <BlogsListPage /> },
      { path: '/blog', element: <BlogsListPage /> },
      { path: '/contact-messages', element: <ContactMessagesPage /> },
      { path: '/creators', element: <CreatorsListPage /> },
      { path: '/payments', element: <PaymentsListPage /> },
      { path: '/returns', element: <ReturnsListPage /> },
      { path: '/returns/:id', element: <ReturnDetailsPage /> },
      { path: '/reports', element: <ReportsPage /> },
      { path: '/settings/notifications', element: <NotificationSettingsPage /> },
      { path: '/settings/delivery', element: <DeliverySettingsPage /> },
      { path: '/settings', element: <TeamSettingsPage /> },
    ],
  },
  {
    element: <AuthLayout />,
    children: [{ path: '/login', element: <AdminLoginPage /> }],
  },
], { basename: import.meta.env.BASE_URL.replace(/\/+$/, '') || '/' });
