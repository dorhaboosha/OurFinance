"use client";

import { Button, CloseButton, Dialog, Field, Grid, Input, Portal, Stack } from "@chakra-ui/react";
import { useTranslations } from "next-intl";
import { type FormEvent, useState } from "react";
import { dialogFromMdUp } from "@/components/dialog-styles";
import { Select } from "@/components/select";
import { appConfig } from "@/config/app.config";
import { LIST_SORTS, type ListQuery } from "@/modules/transactions/list-query";
import type { FormOptions } from "@/modules/transactions/types";

type Props = {
  query: ListQuery;
  options: FormOptions;
  onApply: (query: ListQuery) => void;
  onClose: () => void;
};

/**
 * The filters and the sorting (spec 12.4, 12.5), applied together. Rendered only while
 * open, so it always starts from what the list shows now.
 */
export function FilterDialog({ query, options, onApply, onClose }: Props) {
  const t = useTranslations("transactionFilters");
  const [values, setValues] = useState(query);

  function set(field: keyof ListQuery, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
  }

  function setType(type: string) {
    const category = options.categories.find((item) => item.id === values.category);
    set("type", type);
    if (type && category?.type !== type) set("category", "");
  }

  function apply(event: FormEvent) {
    event.preventDefault();
    onClose();
    onApply({ ...values, until: "" });
  }

  const any = { value: "", label: t("any") };
  const itemsOf = (list: { id: string; name: string; isActive: boolean }[]) =>
    list.map((item) => ({
      value: item.id,
      label: item.isActive ? item.name : t("inactive", { name: item.name }),
    }));
  const categoryGroups = (["EXPENSE", "INCOME"] as const)
    .filter((type) => !values.type || values.type === type)
    .map((type) => ({
      label: t("categoriesOf", { type }),
      items: itemsOf(options.categories.filter((category) => category.type === type)),
    }));
  const methodsOf = (key: string) =>
    itemsOf(options.paymentMethods.filter((method) => method.memberKey === key));

  return (
    <Dialog.Root
      open
      onOpenChange={(details) => !details.open && onClose()}
      size={{ base: "full", md: "lg" }}
      placement="center"
      scrollBehavior="inside"
    >
      <Portal>
        <Dialog.Backdrop />
        <Dialog.Positioner>
          <Dialog.Content asChild css={dialogFromMdUp}>
            <form onSubmit={apply} noValidate>
              <Dialog.Header>
                <Dialog.Title>{t("title")}</Dialog.Title>
              </Dialog.Header>
              <Dialog.Body>
                <Stack gap="5">
                  <Field.Root>
                    <Field.Label>{t("sort")}</Field.Label>
                    <Select
                      value={values.sort}
                      onChange={(value) => set("sort", value)}
                      items={LIST_SORTS.map((sort) => ({ value: sort, label: t(`sorts.${sort}`) }))}
                    />
                  </Field.Root>

                  <Grid templateColumns="repeat(2, minmax(0, 1fr))" gap="4">
                    {(["from", "to"] as const).map((field) => (
                      <Field.Root key={field}>
                        <Field.Label>{t(field)}</Field.Label>
                        <Input
                          type="date"
                          value={values[field]}
                          min={appConfig.limits.minTransactionDate}
                          onChange={(event) => set(field, event.target.value)}
                          size="lg"
                        />
                      </Field.Root>
                    ))}
                  </Grid>

                  <Field.Root>
                    <Field.Label>{t("type")}</Field.Label>
                    <Select
                      value={values.type}
                      onChange={setType}
                      items={[
                        any,
                        { value: "EXPENSE", label: t("categoriesOf", { type: "EXPENSE" }) },
                        { value: "INCOME", label: t("categoriesOf", { type: "INCOME" }) },
                      ]}
                    />
                  </Field.Root>

                  <Field.Root>
                    <Field.Label>{t("category")}</Field.Label>
                    <Select
                      value={values.category}
                      onChange={(value) => set("category", value)}
                      items={[any]}
                      groups={categoryGroups}
                    />
                  </Field.Root>

                  {values.tab === "mine" && (
                    <Field.Root>
                      <Field.Label>{t("scope")}</Field.Label>
                      <Select
                        value={values.scope}
                        onChange={(value) => set("scope", value)}
                        items={[
                          any,
                          { value: "PERSONAL", label: t("personal") },
                          { value: "SHARED", label: t("shared") },
                        ]}
                      />
                    </Field.Root>
                  )}

                  <Field.Root>
                    <Field.Label>{t("paymentMethod")}</Field.Label>
                    <Select
                      value={values.method}
                      onChange={(value) => set("method", value)}
                      items={values.tab === "mine" ? [any, ...methodsOf(options.userKey)] : [any]}
                      groups={
                        values.tab === "mine"
                          ? []
                          : options.members.map((member) => ({
                              label: member.displayName,
                              items: methodsOf(member.key),
                            }))
                      }
                    />
                  </Field.Root>
                </Stack>
              </Dialog.Body>
              <Dialog.Footer>
                <Button variant="outline" size={{ base: "md", md: "lg" }} onClick={onClose}>
                  {t("cancel")}
                </Button>
                <Button
                  type="submit"
                  size={{ base: "md", md: "lg" }}
                  bg="brand"
                  color="white"
                  _hover={{ bg: "brandHover" }}
                >
                  {t("apply")}
                </Button>
              </Dialog.Footer>
              <Dialog.CloseTrigger asChild>
                <CloseButton size="lg" aria-label={t("close")} />
              </Dialog.CloseTrigger>
            </form>
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  );
}
