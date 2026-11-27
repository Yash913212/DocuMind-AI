export function getRailNavigationPresentation(isActive) {
  if (isActive) {
    return {
      buttonClass: "bg-brass/15 border border-brass/70 text-brass shadow-lg shadow-brass/25",
      iconClass: "text-brass",
    };
  }

  return {
    buttonClass: "bg-white/[0.035] border border-white/10 text-[#d8d8d4] hover:bg-white/[0.11] hover:text-white hover:border-white/25",
    iconClass: "text-[#d8d8d4] group-hover:text-white",
  };
}
