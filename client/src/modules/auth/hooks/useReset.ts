import { useState } from "react";
import { authService } from "../api";
import { useNavigate } from "react-router-dom";

export const useForgetPassword = () => {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const forgotPassword = async (email: string): Promise<string> => {
    setIsLoading(true);
    setError(null);
    try {
      // Backend responds with a flat { success, message } — no `data` wrapper.
      const result = await authService.forgotPassword(email);
      return result.message;
    } catch (err: any) {
      const message = err.response?.data?.message || "Failed to send password reset email. Please try again.";
      setError(message);
      // Rethrow so the caller actually knows this failed, instead of the
      // page silently moving on to the "check your inbox" screen.
      throw err;
    } finally {
      setIsLoading(false);
    }
  };

  return { forgotPassword, isLoading, error };
};

export const useResetPassword = () => {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();

  const resetPassword = async (token: string, newPassword: string) => {
    setIsLoading(true);
    setError(null);
    try {
      const result = await authService.resetPassword(token, newPassword);
      navigate("/auth/login"); // Redirect to login after successful password reset
      return result;
    } catch (err: any) {
      const message = err.response?.data?.message || "Failed to reset password. Please try again.";
      setError(message);
      throw err;
    } finally {
      setIsLoading(false);
    }
  };

  return { resetPassword, isLoading, error };
};