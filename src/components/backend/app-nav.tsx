"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Ellipsis,
  Home,
  Compass,
  Users,
  Bell,
  Bookmark,
  UserRound,
  Shield,
  MessageCircle,
  Calendar,
} from "lucide-react";
const items = [
  { href: "/feed", kk: "Лента", ru: "Лента", Icon: Home },
  { href: "/discover", kk: "Қаланы ашу", ru: "Открыть город", Icon: Compass },
  { href: "/people", kk: "Тұрғындар", ru: "Жители", Icon: Users },
  { href: "/communities", kk: "Қауымдастықтар", ru: "Сообщества", Icon: Users },
  { href: "/notifications", kk: "Хабарламалар", ru: "Уведомления", Icon: Bell },
  { href: "/saved", kk: "Бетбелгілер", ru: "Закладки", Icon: Bookmark },
  { href: "/profile", kk: "Профиль", ru: "Профиль", Icon: UserRound },
];
export function AppNav({
  locale,
  moderator = false,
  messages = false,
  events = false,
  mobile = false,
}: {
  locale: string;
  moderator?: boolean;
  messages?: boolean;
  events?: boolean;
  mobile?: boolean;
}) {
  const path = usePathname();
  const links = [
    ...items,
    ...(events
      ? [
          {
            href: "/events",
            kk: "Оқиғалар",
            ru: "События",
            Icon: Calendar,
          },
        ]
      : []),
    ...(messages
      ? [
          {
            href: "/messages",
            kk: "Жеке хабарлар",
            ru: "Сообщения",
            Icon: MessageCircle,
          },
        ]
      : []),
    ...(moderator
      ? [
          {
            href: "/moderation",
            kk: "Модерация",
            ru: "Модерация",
            Icon: Shield,
          },
        ]
      : []),
  ];
  const primary = ["/feed", "/communities", "/messages", "/profile"];
  const renderLink = ({ href, kk, ru, Icon }: (typeof items)[number]) => (
    <Link
      key={href}
      onClick={(e) =>
        e.currentTarget.closest<HTMLElement>("[popover]")?.hidePopover()
      }
      href={href}
      aria-label={locale === "kk" ? kk : ru}
      aria-current={
        path === href || path.startsWith(href + "/") ? "page" : undefined
      }
    >
      <Icon size={21} strokeWidth={1.8} aria-hidden="true" />
      <span>{locale === "kk" ? kk : ru}</span>
    </Link>
  );
  return (
    <nav
      className="app-nav"
      aria-label={locale === "kk" ? "Негізгі навигация" : "Основная навигация"}
    >
      {mobile ? (
        <>
          {primary
            .flatMap((href) => links.filter((link) => link.href === href))
            .map((link) =>
              renderLink(
                link.href === "/feed"
                  ? { ...link, kk: "Басты", ru: "Главная" }
                  : link,
              ),
            )}
          <button type="button" popoverTarget="city-more" className="nav-more">
            <Ellipsis aria-hidden="true" />
            <span>{locale === "kk" ? "Тағы" : "Ещё"}</span>
          </button>
          <div id="city-more" popover="auto" className="nav-sheet">
            {links
              .filter((link) => !primary.includes(link.href))
              .map(renderLink)}
          </div>
        </>
      ) : (
        links.map(renderLink)
      )}
    </nav>
  );
}
