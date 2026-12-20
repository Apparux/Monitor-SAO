// V4/V6 双栈标识：公开页由后端下发 has_ipv4 / has_ipv6 布尔值（不暴露 IP 地址），
// 旧版或登录态仍兼容读取 ipv4 / ipv6 字符串是否非空。样式由 .ip-stack-badge 提供，
// 采用低噪中性微胶囊，避免与业务标签及主题语义色抢戏。
export function IpStackBadges({
  hasIpv4,
  hasIpv6,
  ipv4,
  ipv6,
}: {
  hasIpv4?: boolean | null;
  hasIpv6?: boolean | null;
  ipv4?: string | null;
  ipv6?: string | null;
}) {
  const showV4 = hasIpv4 != null ? Boolean(hasIpv4) : Boolean(ipv4);
  const showV6 = hasIpv6 != null ? Boolean(hasIpv6) : Boolean(ipv6);
  if (!showV4 && !showV6) return null;
  return (
    <>
      {showV4 ? <span className="ip-stack-badge">V4</span> : null}
      {showV6 ? <span className="ip-stack-badge">V6</span> : null}
    </>
  );
}
