interface LogoProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function Logo({ size = 'md', className = '' }: LogoProps) {
  const dimensions =
    size === 'sm'
      ? 'w-[108px] h-[28px]'
      : size === 'lg'
        ? 'w-[152px] h-[40px]'
        : 'w-[128px] h-[34px]';

  return (
    <span
      className={`relative inline-flex items-center justify-center overflow-hidden shrink-0 select-none ${dimensions} ${className}`}
    >
      <img
        src="/assets/aistudio/Designer__1__232bba99.png"
        alt="Taskora"
        referrerPolicy="no-referrer"
        className="w-full h-full object-cover object-center mix-blend-multiply scale-[1.06]"
        draggable={false}
      />
    </span>
  );
}
