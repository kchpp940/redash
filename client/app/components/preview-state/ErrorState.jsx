import React from "react";
import PropTypes from "prop-types";
import BigMessage from "@/components/BigMessage";
import { LIST_STATE_ICONS } from "@/components/preview-state/icons";

export default function ErrorState({ icon, message, children, ...rest }) {
  return (
    <div className="text-center" data-test="ListErrorState">
      <BigMessage icon={icon} message={message} {...rest}>
        {children}
      </BigMessage>
    </div>
  );
}

ErrorState.propTypes = {
  icon: PropTypes.string,
  message: PropTypes.string,
  children: PropTypes.node,
};

ErrorState.defaultProps = {
  icon: LIST_STATE_ICONS.error,
  message: "Something went wrong. Please try again later.",
  children: null,
};
