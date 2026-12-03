import { Flex, Heading, Text } from "@radix-ui/themes";
import { type JSX, useId } from "react";
import type { DoctorProfile } from "../types";
import { DoctorCard } from "./doctor-card";

export function DoctorList({
  doctors,
  onBook,
}: {
  doctors: DoctorProfile[];
  onBook: (doctor: DoctorProfile) => void;
}): JSX.Element {
  const countId = useId();
  return (
    <section aria-labelledby={countId}>
      <Heading id={countId} as="h2" size="4" mb="4">
        {doctors.length === 1
          ? "1 doctor available"
          : `${doctors.length} doctors available`}
      </Heading>
      {doctors.length === 0 ? (
        <Flex
          direction="column"
          align="center"
          gap="1"
          py="9"
          className="rounded-2xl bg-[var(--mp-surface)]"
        >
          <Text weight="medium">No doctors match these filters</Text>
          <Text size="2" color="gray">
            Clear a filter or widen the fee range to see more doctors.
          </Text>
        </Flex>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {doctors.map((doctor) => (
            <DoctorCard key={doctor.id} doctor={doctor} onBook={onBook} />
          ))}
        </div>
      )}
    </section>
  );
}
