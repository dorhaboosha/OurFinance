"use client";

import { Button } from "@chakra-ui/react";
import { useCanSave } from "@/components/connection/connection-state";

/**
 * Leaves the first-login screen ("done", or "skip" when nothing was added). It saves that
 * the member was welcomed, so it's off without a connection, like every other save (spec
 * 16); the notice at the top says why.
 */
export function FinishButton({ label, primary }: { label: string; primary: boolean }) {
  const canSave = useCanSave();
  return (
    <Button
      type="submit"
      size="lg"
      w={{ base: "full", sm: "auto" }}
      disabled={!canSave}
      {...(primary
        ? { bg: "brand", color: "white", _hover: { bg: "brandHover" } }
        : { variant: "outline" })}
    >
      {label}
    </Button>
  );
}
