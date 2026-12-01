'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { MoreVertical } from 'lucide-react';

/**
 * Reusable portal-rendered Three-Dots (MoreVertical) dropdown menu for ERP tables.
 * Uses fixed positioning via React Portal so menus are never clipped by overflow-x-auto containers.
 *
 * item shape:
 * {
 *   label: string,
 *   icon?: ComponentType,
 *   href?: string,
 *   onClick?: () => void,
 *   variant?: 'default' | 'primary' | 'success' | 'warning' | 'danger',
 *   disabled?: boolean,
 *   hidden?: boolean,
 *   dividerBefore?: boolean,
 *   target?: string,
 *   title?: string
 * }
 */
export default function TableActionMenu({ items = [], label = 'Row actions', align = 'right' }) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [coords, setCoords] = useState({ top: 0, left: 0, right: 0, openUp: false });

  const triggerRef = useRef(null);
  const menuRef = useRef(null);

  const visibleItems = items.filter((item) => item && !item.hidden);

  useEffect(() => {
    setMounted(true);
  }, []);

  const updatePosition = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const estimatedHeight = Math.min(340, visibleItems.length * 38 + 24);
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUp = spaceBelow < estimatedHeight && rect.top > estimatedHeight;

    setCoords({
      top: openUp ? rect.top - 6 : rect.bottom + 6,
      right: Math.max(8, window.innerWidth - rect.right),
      left: Math.max(8, rect.left),
      openUp
    });
  }, [visibleItems.length]);

  useEffect(() => {
    if (!open) return;
    updatePosition();

    const handleOutside = (e) => {
      if (
        menuRef.current &&
        !menuRef.current.contains(e.target) &&
        triggerRef.current &&
        !triggerRef.current.contains(e.target)
      ) {
        setOpen(false);
      }
    };

    const handleEscape = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };

    const handleScrollOrResize = () => {
      setOpen(false);
    };

    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEscape);
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);

    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEscape);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [open, updatePosition]);

  if (visibleItems.length === 0) return null;

  const variantClasses = {
    default: 'text-[#19324D] hover:bg-[#F4F8FC] hover:text-[#0077B6]',
    primary: 'text-[#0077B6] hover:bg-[#EAF3FB]',
    success: 'text-[#178553] hover:bg-[#EAF8F1]',
    warning: 'text-amber-700 hover:bg-amber-50',
    danger: 'text-[#F5365C] hover:bg-[#FDF2F2]'
  };

  const iconVariantClasses = {
    default: 'text-[#71869B]',
    primary: 'text-[#0077B6]',
    success: 'text-[#20A36B]',
    warning: 'text-amber-600',
    danger: 'text-[#F5365C]'
  };

  return (
    <div className="inline-flex items-center justify-center relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        className={`w-8 h-8 rounded-lg inline-flex items-center justify-center border transition cursor-pointer ${
          open
            ? 'bg-[#EAF3FB] border-[#0077B6]/40 text-[#0077B6] shadow-xs'
            : 'bg-white border-[#DFEAF2] text-[#71869B] hover:text-[#0077B6] hover:bg-[#EAF3FB] hover:border-[#0077B6]/30 shadow-xs'
        }`}
        aria-label={label}
        aria-expanded={open}
        aria-haspopup="menu"
        title={label}
      >
        <MoreVertical className="w-4 h-4" />
      </button>

      {open &&
        mounted &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            style={{
              position: 'fixed',
              top: `${coords.top}px`,
              ...(align === 'left' ? { left: `${coords.left}px` } : { right: `${coords.right}px` }),
              transform: coords.openUp ? 'translateY(-100%)' : 'none'
            }}
            className="z-[9990] min-w-[190px] max-w-[240px] bg-white rounded-xl erp-modal-panel border border-[#DFEAF2] py-1.5 px-1.5 animate-in fade-in duration-100"
            onClick={(e) => e.stopPropagation()}
          >
            {visibleItems.map((item, idx) => {
              const Icon = item.icon;
              const v = item.variant || 'default';
              const rowCls = `w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold text-left transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${variantClasses[v] || variantClasses.default}`;

              return (
                <div key={`${item.label}-${idx}`}>
                  {item.dividerBefore && idx > 0 && (
                    <div className="my-1 border-t border-[#DFEAF2]" />
                  )}
                  {item.href ? (
                    <Link
                      href={item.href}
                      target={item.target}
                      rel={item.target === '_blank' ? 'noopener noreferrer' : undefined}
                      onClick={() => setOpen(false)}
                      className={rowCls}
                      title={item.title}
                      role="menuitem"
                    >
                      {Icon && <Icon className={`w-3.5 h-3.5 shrink-0 ${iconVariantClasses[v] || iconVariantClasses.default}`} />}
                      <span className="truncate">{item.label}</span>
                    </Link>
                  ) : (
                    <button
                      type="button"
                      disabled={item.disabled}
                      onClick={() => {
                        setOpen(false);
                        item.onClick?.();
                      }}
                      className={rowCls}
                      title={item.title}
                      role="menuitem"
                    >
                      {Icon && <Icon className={`w-3.5 h-3.5 shrink-0 ${iconVariantClasses[v] || iconVariantClasses.default}`} />}
                      <span className="truncate">{item.label}</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>,
          document.body
        )}
    </div>
  );
}
