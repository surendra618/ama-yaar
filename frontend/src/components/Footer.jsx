import { Link } from "react-router-dom";

// lucide-react no longer ships brand/social marks — small inline glyphs instead.
const FacebookIcon = (props) => (
  <svg viewBox="0 0 24 24" fill="currentColor" {...props}>
    <path d="M22 12.06C22 6.5 17.52 2 12 2S2 6.5 2 12.06c0 5 3.66 9.15 8.44 9.94v-7.03H7.9v-2.9h2.54V9.85c0-2.5 1.49-3.89 3.77-3.89 1.09 0 2.23.2 2.23.2v2.46h-1.26c-1.24 0-1.63.77-1.63 1.56v1.88h2.78l-.44 2.9h-2.34V22c4.78-.79 8.44-4.94 8.44-9.94Z" />
  </svg>
);
const InstagramIcon = (props) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    {...props}
  >
    <rect x="3" y="3" width="18" height="18" rx="5" />
    <circle cx="12" cy="12" r="4" />
    <circle cx="17.2" cy="6.8" r="1" fill="currentColor" stroke="none" />
  </svg>
);
const YoutubeIcon = (props) => (
  <svg viewBox="0 0 24 24" fill="currentColor" {...props}>
    <path d="M23 12s0-3.6-.46-5.3a2.9 2.9 0 0 0-2-2C18.9 4.2 12 4.2 12 4.2s-6.9 0-8.54.5a2.9 2.9 0 0 0-2 2C1 8.4 1 12 1 12s0 3.6.46 5.3a2.9 2.9 0 0 0 2 2c1.64.5 8.54.5 8.54.5s6.9 0 8.54-.5a2.9 2.9 0 0 0 2-2C23 15.6 23 12 23 12ZM9.8 15.5v-7l6 3.5-6 3.5Z" />
  </svg>
);
const WhatsAppIcon = (props) => (
  <svg viewBox="0 0 24 24" fill="currentColor" {...props}>
    <path d="M20.52 3.48A11.86 11.86 0 0 0 12.08 0C5.5 0 .15 5.35.15 11.93c0 2.1.55 4.15 1.6 5.96L0 24l6.27-1.64a11.9 11.9 0 0 0 5.8 1.48h.01c6.58 0 11.93-5.35 11.93-11.93 0-3.19-1.24-6.19-3.49-8.43ZM12.08 21.8a9.9 9.9 0 0 1-5.05-1.39l-.36-.21-3.72.98.99-3.63-.24-.37a9.86 9.86 0 1 1 8.38 4.62Zm5.42-7.39c-.3-.15-1.75-.86-2.02-.96-.27-.1-.47-.15-.67.15s-.77.96-.94 1.16c-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.47-.89-.79-1.49-1.76-1.66-2.06-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.18.2-.3.3-.5.1-.2.05-.38-.03-.53-.07-.15-.67-1.61-.92-2.2-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.01-1.04 2.47s1.07 2.87 1.22 3.07c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.08 1.75-.72 2-1.41.25-.7.25-1.29.17-1.42-.08-.13-.27-.2-.57-.35Z" />
  </svg>
);

export default function Footer() {
  return (
    <footer className="bg-[#f0f0f0] text-black border-t border-black/10 overflow-hidden">
      <div className="mx-auto max-w-[1480px] px-4 sm:px-6 lg:px-12 py-14">
        {/* Main Grid */}
        <div className="grid grid-cols-1 gap-10 md:grid-cols-12">
          {/* Brand Info Column */}
          <div className="md:col-span-4 lg:col-span-4 flex flex-col items-center md:items-start text-center md:text-left">
            <Link to="/" className="inline-block leading-none group">
              <img
                src="/logo-black.png"
                alt="AMA YAAR"
                className="h-16 sm:h-20 w-auto object-contain transition-opacity group-hover:opacity-90 mx-auto md:mx-0"
              />
            </Link>

            <p className="mt-5 max-w-md text-xs sm:text-sm leading-relaxed text-black/60 text-center md:text-left">
              At AMAYAAR, style is more than just what you wear — it's how you
              express yourself. Our clothing and footwear are designed to match
              your individuality and confidence. Style ka lafda? AMAYAAR has you
              covered.
            </p>

            <div className="mt-6 flex items-center justify-center md:justify-start gap-3">
              <a
                href="https://www.facebook.com/profile.php?id=61593692763954"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Facebook"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-[#1877f2] text-white shadow-xs transition hover:scale-110 active:scale-95"
              >
                <FacebookIcon className="h-4 w-4" />
              </a>
              <a
                href="https://www.instagram.com/amayaar.in"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Instagram"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-tr from-[#f09433] via-[#e6683c] to-[#bc1888] text-white shadow-xs transition hover:scale-110 active:scale-95"
              >
                <InstagramIcon className="h-4 w-4" />
              </a>
              <a
                href="https://www.youtube.com/@Amayaarofficial"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="YouTube"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-[#ff0000] text-white shadow-xs transition hover:scale-110 active:scale-95"
              >
                <YoutubeIcon className="h-4 w-4" />
              </a>
              <a
                href="https://wa.me/919876543210"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Chat with us on WhatsApp"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-[#25d366] text-white shadow-xs transition hover:scale-110 active:scale-95"
              >
                <WhatsAppIcon className="h-4 w-4" />
              </a>
            </div>
          </div>

          {/* Spacing / Column items */}
          <div className="grid grid-cols-2 gap-6 sm:grid-cols-4 md:col-span-8 lg:col-span-8 md:pl-4 text-center md:text-left">
            {/* SHOP FITS */}
            <div
              data-aos="fade-up"
              data-aos-delay="100"
              data-aos-duration="600"
              className="flex flex-col items-center md:items-start"
            >
              <h4 className="text-xs font-bold uppercase tracking-widest text-black mb-4">
                SHOP FITS
              </h4>
              <ul className="space-y-2.5 text-xs sm:text-sm text-black/60">
                <li>
                  <Link
                    to="/products?isNewArrival=true"
                    className="hover:text-black transition"
                  >
                    New Arrivals
                  </Link>
                </li>
                <li>
                  <Link
                    to="/products?category=oversized-printed"
                    className="hover:text-black transition"
                  >
                    Oversized Tees
                  </Link>
                </li>
                <li>
                  <Link
                    to="/products?search=cargo"
                    className="hover:text-black transition"
                  >
                    Cargo &amp; Pants
                  </Link>
                </li>
                <li>
                  <Link
                    to="/products?search=acid+wash"
                    className="hover:text-black transition"
                  >
                    Acid Wash Fits
                  </Link>
                </li>
                <li>
                  <Link
                    to="/products?isBestSeller=true"
                    className="hover:text-black transition"
                  >
                    Best Sellers
                  </Link>
                </li>
              </ul>
            </div>

            {/* HELP */}
            <div
              data-aos="fade-up"
              data-aos-delay="150"
              data-aos-duration="600"
              className="flex flex-col items-center md:items-start"
            >
              <h4 className="text-xs font-bold uppercase tracking-widest text-black mb-4">
                HELP
              </h4>
              <ul className="space-y-2.5 text-xs sm:text-sm text-black/60">
                <li>
                  <Link
                    to="/track"
                    className="hover:text-black transition"
                  >
                    Track your order
                  </Link>
                </li>
                <li>
                  <Link
                    to="/customer-support"
                    className="hover:text-black transition"
                  >
                    Customer support
                  </Link>
                </li>
                <li>
                  <Link to="/terms" className="hover:text-black transition">
                    Shipping &amp; Returns
                  </Link>
                </li>
                <li>
                  <Link
                    to="/privacy-policy"
                    className="hover:text-black transition"
                  >
                    Privacy Policy
                  </Link>
                </li>
                <li>
                  <Link to="/terms" className="hover:text-black transition">
                    Terms &amp; Conditions
                  </Link>
                </li>
              </ul>
            </div>

            {/* FAQ & ACCOUNT */}
            <div
              data-aos="fade-up"
              data-aos-delay="200"
              data-aos-duration="600"
              className="flex flex-col items-center md:items-start"
            >
              <h4 className="text-xs font-bold uppercase tracking-widest text-black mb-4">
                FAQ &amp; ACCOUNT
              </h4>
              <ul className="space-y-2.5 text-xs sm:text-sm text-black/60">
                <li>
                  <Link
                    to="/account/profile"
                    className="hover:text-black transition"
                  >
                    My Account
                  </Link>
                </li>
                <li>
                  <Link
                    to="/account/orders"
                    className="hover:text-black transition"
                  >
                    Order History
                  </Link>
                </li>
                <li>
                  <Link
                    to="/account/wishlist"
                    className="hover:text-black transition"
                  >
                    Wishlist Fits
                  </Link>
                </li>
                <li>
                  <Link to="/products" className="hover:text-black transition">
                    Size &amp; Fit Guide
                  </Link>
                </li>
                <li>
                  <Link to="/products" className="hover:text-black transition">
                    Search Catalog
                  </Link>
                </li>
              </ul>
            </div>

            {/* COMPANY */}
            <div
              data-aos="fade-up"
              data-aos-delay="250"
              data-aos-duration="600"
              className="flex flex-col items-center md:items-start"
            >
              <h4 className="text-xs font-bold uppercase tracking-widest text-black mb-4">
                COMPANY
              </h4>
              <ul className="space-y-2.5 text-xs sm:text-sm text-black/60">
                <li>
                  <Link to="/about" className="hover:text-black transition">
                    About Us
                  </Link>
                </li>
                <li>
                  <Link to="/pages/creators" className="hover:text-black transition font-semibold text-black">
                    Creators Program &rarr;
                  </Link>
                </li>
                <li>
                  <Link to="/contact" className="hover:text-black transition">
                    Contact Us
                  </Link>
                </li>
                <li>
                  <Link to="/blog" className="hover:text-black transition">
                    AMA YAAR Blog
                  </Link>
                </li>
              </ul>
            </div>
          </div>
        </div>

        {/* Bottom copyright line */}
        <div className="mt-14 flex flex-col items-center justify-between gap-3 border-t border-black/10 pt-6 text-xs text-black/50 sm:flex-row">
          <p>© {new Date().getFullYear()} AMAYAAR. All rights reserved.</p>
          <p className="text-xs text-black/50 font-medium">Style Ka Lafda</p>
        </div>
      </div>
    </footer>
  );
}
