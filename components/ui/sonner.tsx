"use client"

import { useTheme } from "next-themes"
import { Toaster as Sonner, type ToasterProps } from "sonner"
import { Alert02Icon, CheckmarkCircle02Icon, InformationCircleIcon, Loading03Icon, MultiplicationSignCircleIcon } from "@hugeicons/core-free-icons"
import { Icon } from "@/components/common/Icon"

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme()

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      className="toaster group"
      icons={{
        success: (
          <Icon icon={CheckmarkCircle02Icon} className="size-4" />
        ),
        info: (
          <Icon icon={InformationCircleIcon} className="size-4" />
        ),
        warning: (
          <Icon icon={Alert02Icon} className="size-4" />
        ),
        error: (
          <Icon icon={MultiplicationSignCircleIcon} className="size-4" />
        ),
        loading: (
          <Icon icon={Loading03Icon} className="size-4 animate-spin" />
        ),
      }}
      toastOptions={{
        classNames: {
          toast: "cn-toast",
        },
      }}
      {...props}
    />
  )
}

export { Toaster }
