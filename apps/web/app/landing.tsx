'use client';
import { useEffect, useState, type ReactNode } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  CalendarHeart,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  HeartHandshake,
  Flower2,
  MapPin,
  Search,
  Store,
  Wallet,
} from 'lucide-react';
import { api, type Locale } from './planning/model';
import { categoryName, type Category, type PackageDetail } from './catalog-types';
import { Listing } from './listing';
import { Brand, Loading } from './ui/primitives';
import { copy } from './copy';

const scenes = ['portrait', 'venue', 'flowers'];
function Hero({ locale }: { locale: Locale }) {
  const [slide, setSlide] = useState(0);
  const en = locale === 'en';
  const descriptions = en
    ? ['Newlyweds in a garden', 'Garden reception', 'Bridal bouquet']
    : ['គូស្វាមីភរិយាក្នុងសួន', 'ពិធីជប់លៀងក្នុងសួន', 'បាច់ផ្កាកូនក្រមុំ'];
  return (
    <section className="hero" data-slide={slide}>
      <div className="hero-copy">
        <div className="eyebrow">
          <Flower2 size={19} /> {en ? 'Wedding planning in Cambodia' : 'រៀបចំមង្គលការនៅកម្ពុជា'}
        </div>
        <h1>
          {en ? 'Your wedding,' : 'មង្គលការរបស់អ្នក'}
          <br />
          <em>{en ? 'beautifully planned.' : 'រៀបចំយ៉ាងប្រណីត'}</em>
        </h1>
        <p>
          {en
            ? 'Find wedding services, plan every ceremony, and manage your guests and budget in one place.'
            : 'ស្វែងរកសេវាមង្គលការ រៀបចំពិធី និងគ្រប់គ្រងភ្ញៀវនិងថវិការបស់អ្នកនៅកន្លែងតែមួយ។'}
        </p>
        <div className="hero-actions">
          <a className="button" href="#register">
            {en ? 'Start planning' : 'ចាប់ផ្តើមរៀបចំ'}
            <ArrowRight size={20} />
          </a>
          <a className="button outline" href={'/' + locale + '/catalog?view=packages'}>
            {en ? 'Explore services' : 'ស្វែងរកសេវាកម្ម'}
          </a>
        </div>
      </div>
      <div className="hero-portrait">
        <img
          key={slide}
          fetchPriority="high"
          src={'/wedding/' + scenes[slide] + '.webp'}
          alt={descriptions[slide]}
        />
        <div className="scene-controls">
          <button
            aria-label={en ? 'Previous photo' : 'រូបថតមុន'}
            onClick={() => setSlide((slide + scenes.length - 1) % scenes.length)}
          >
            <ChevronLeft size={19} />
          </button>
          <span aria-live="polite" className="sr-only">
            {descriptions[slide]}
          </span>
          <span aria-hidden>
            0{slide + 1} / 0{scenes.length}
          </span>
          <button
            aria-label={en ? 'Next photo' : 'រូបថតបន្ទាប់'}
            onClick={() => setSlide((slide + 1) % scenes.length)}
          >
            <ChevronRight size={19} />
          </button>
        </div>
      </div>
    </section>
  );
}

function Discovery({ locale }: { locale: Locale }) {
  const en = locale === 'en',
    base = '/' + locale + '/catalog';
  const [categories, setCategories] = useState<Category[]>();
  const [packages, setPackages] = useState<PackageDetail[]>();
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    Promise.all([
      api<Category[]>('catalog/categories'),
      api<{ items: PackageDetail[] }>('catalog/packages?size=3'),
    ])
      .then(([groups, services]) => {
        if (active) {
          setCategories(groups);
          setPackages(services.items);
        }
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, []);
  if (error)
    return (
      <p className="landing-section" role="alert">
        {copy[locale].failed} <a href={base}>{en ? 'Wedding directory' : 'បញ្ជីសេវាមង្គលការ'}</a>
      </p>
    );
  if (!categories || !packages) return <Loading locale={locale} />;
  return (
    <>
      {!!categories.length && (
        <section className="landing-section">
          <div className="section-top">
            <h2>{en ? 'Explore by category' : 'ស្វែងរកតាមប្រភេទសេវា'}</h2>
            <a href={base + '?view=packages'}>
              {en ? 'View all services' : 'មើលសេវាទាំងអស់'}
              <ArrowRight size={18} />
            </a>
          </div>
          <div className="category-grid">
            {categories.slice(0, 6).map((c) => {
              const art = /venue|hall/i.test(c.name_en)
                ? 'venue'
                : /phot|video/i.test(c.name_en)
                  ? 'photography'
                  : /flor|flower/i.test(c.name_en)
                    ? 'flowers'
                    : 'rings';
              return (
                <a key={c.id} href={base + '?view=packages&category=' + c.id}>
                  <img src={'/wedding/' + art + '.webp'} alt="" />
                  <span>
                    {categoryName(c, locale)}
                    <ArrowUpRight size={20} />
                  </span>
                </a>
              );
            })}
          </div>
        </section>
      )}
      {!!packages.length && (
        <section className="landing-section featured">
          <div className="section-top">
            <h2>{en ? 'Featured wedding services' : 'សេវាមង្គលការពិសេស'}</h2>
            <a href={base + '?view=packages'}>
              {en ? 'All packages' : 'កញ្ចប់សេវាទាំងអស់'}
              <ArrowRight size={18} />
            </a>
          </div>
          <div className="tiles">
            {packages.map((item) => (
              <Listing
                key={item.id}
                item={item}
                locale={locale}
                href={base + '/packages/' + item.id + '?view=packages'}
              />
            ))}
          </div>
        </section>
      )}
    </>
  );
}

export function Landing({ locale, children }: { locale: Locale; children: ReactNode }) {
  const en = locale === 'en',
    base = '/' + locale;
  const steps = [
    {
      Icon: CalendarHeart,
      title: en ? 'Create your wedding' : 'បង្កើតគម្រោងអាពាហ៍ពិពាហ៍',
      copy: en
        ? 'Add your names and wedding date. Set a time and place for each ceremony.'
        : 'បញ្ចូលឈ្មោះ និងថ្ងៃរៀបការ។ កំណត់ពេលវេលា និងទីតាំងសម្រាប់ពិធីនីមួយៗ។',
    },
    {
      Icon: HeartHandshake,
      title: en ? 'Choose your services' : 'ជ្រើសរើសសេវាកម្ម',
      copy: en
        ? 'Compare packages and request a booking. Accept an available offer to reserve the time.'
        : 'ប្រៀបធៀបកញ្ចប់សេវា និងស្នើសុំកក់។ យល់ព្រមលើសំណើតម្លៃដែលទំនេរ ដើម្បីកក់ពេល។',
    },
    {
      Icon: CheckCheck,
      title: en ? 'Track the details' : 'តាមដានព័ត៌មានលម្អិត',
      copy: en
        ? 'Send private invitations, follow RSVPs and record expenses as you check off tasks.'
        : 'ផ្ញើលិខិតអញ្ជើញឯកជន តាមដានការឆ្លើយតប កត់ត្រាចំណាយ និងបំពេញកិច្ចការ។',
    },
  ];
  return (
    <>
      <main className="landing">
        <Hero locale={locale} />
        <form className="service-finder" action={base + '/catalog'} role="search">
          <input type="hidden" name="view" value="packages" />
          <label>
            <Store size={18} /> {en ? 'Shop or service' : 'ហាង ឬសេវា'}
            <input
              name="q"
              type="search"
              maxLength={160}
              placeholder={en ? 'Try “photography”' : 'ឧ. ថតរូប'}
            />
          </label>
          <label>
            <MapPin size={18} /> {en ? 'Location' : 'ទីតាំង'}
            <input name="location" maxLength={160} placeholder={en ? 'City or province' : 'ក្រុង ឬខេត្ត'} />
          </label>
          <label>
            <Wallet size={18} /> {en ? 'Max price (USD)' : 'តម្លៃអតិបរមា (USD)'}
            <input
              name="max"
              inputMode="decimal"
              pattern="[0-9]{1,10}([.][0-9]{1,2})?"
              title={
                en
                  ? 'Enter a USD amount with up to two decimal places'
                  : 'បញ្ចូលតម្លៃជាដុល្លារ ដោយមានខ្ទង់ទសភាគមិនលើសពីពីរខ្ទង់'
              }
              placeholder={en ? 'Any price' : 'គ្រប់តម្លៃ'}
            />
          </label>
          <button>
            <Search size={19} /> {en ? 'Find services' : 'ស្វែងរកសេវា'}
          </button>
        </form>
        <Discovery locale={locale} />
        <section className="landing-section how" id="how">
          <div className="how-photo" aria-hidden />
          <div className="steps">
            <h2>{en ? 'How it works' : 'របៀបប្រើប្រាស់'}</h2>
            {steps.map(({ Icon, title, copy }) => (
              <section key={title}>
                <Icon size={24} />
                <h3>{title}</h3>
                <p>{copy}</p>
              </section>
            ))}
          </div>
        </section>
        {children}
      </main>
      <footer>
        <Brand locale={locale} />
        <nav>
          <a href={base + '/catalog'}>{en ? 'Wedding directory' : 'បញ្ជីសេវាមង្គលការ'}</a>
          <a href="#signin">{copy[locale].login}</a>
          <a href="#register">{copy[locale].register}</a>
        </nav>
      </footer>
    </>
  );
}
