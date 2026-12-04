import { Box, type BoxProps } from "@chakra-ui/react";
import type { ReactNode } from "react";
import { formatMoney } from "@/lib/money";

type Props = {
  label: string;
  agorot: number;
  /** What it's made of, or what it means. */
  children?: ReactNode;
  gridColumn?: BoxProps["gridColumn"];
};

/** One of a month's sums. Goes in a `dl`. */
export function SumCard({ label, agorot, children, gridColumn }: Props) {
  return (
    <Box borderWidth="1px" borderRadius="md" px="4" py="3" gridColumn={gridColumn}>
      <Box as="dt" color="fg.muted">
        {label}
      </Box>
      <Box as="dd" fontSize={{ base: "xl", md: "2xl" }} fontWeight="bold">
        {formatMoney(agorot)}
      </Box>
      {children && (
        <Box as="dd" color="fg.muted" fontSize="sm">
          {children}
        </Box>
      )}
    </Box>
  );
}
